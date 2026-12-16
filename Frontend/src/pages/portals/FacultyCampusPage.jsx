import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiCalendar, FiBriefcase, FiBookOpen, FiSearch, FiPlus, FiMapPin } from 'react-icons/fi'
import { TableActionButton, TableActionsGroup } from '../../components/TableActionButton.jsx'
import FacultyPortalLayout from '../../features/faculty/components/FacultyPortalLayout.jsx'
import { Field, PortalDialog, Feedback } from '../../components/portals/PortalUI.jsx'
import { getAuthStorage } from '../../auth/auth.js'
import { usePortalData } from '../../hooks/usePortalData.js'
import { teachingService } from '../../services/portals/teachingService.js'
import { downloadText, eventCalendar } from './campusDownloads.js'
import './faculty-campus.css'

const initialResources = [
  { id: 'r1', title: 'Electrical Circuits: Unit I reading', subject: 'Electrical Circuits', type: 'Reading', section: 'Section A', url: 'https://openstax.org/details/books/university-physics-volume-2', note: 'Review basic circuit concepts before the next tutorial.' },
  { id: 'r2', title: 'Data Structures reference', subject: 'Data Structures', type: 'Reference', section: 'Section A', url: 'https://opendsa.org/', note: 'Reference material for algorithms and data structures.' },
]
function useLocal(key, initial) {
  const storageKey = `faculty-campus:${getAuthStorage()?.getItem('btech-user-college-id')}:${getAuthStorage()?.getItem('btech-user-id')}:${key}`
  const [value, setValue] = useState(() => { try { return JSON.parse(localStorage.getItem(storageKey)) ?? initial } catch { return initial } })
  const save = next => { localStorage.setItem(storageKey, JSON.stringify(next)); setValue(next) }
  return [value, save]
}
const metadata = {
  events: ['Meetings & Events', 'Your campus gatherings, faculty responsibilities and meeting follow-ups.', FiCalendar],
  placements: ['Placement Coordination', 'Prepare your mentees and coordinate with the placement cell.', FiBriefcase],
  materials: ['Study Materials', 'Organise subject resources and prepare links for your assigned classes.', FiBookOpen],
}
const SummaryTarget = createContext(null)
export default function FacultyCampusPage({ screen }) {
  const [summaryTarget, setSummaryTarget] = useState(null)
  const [title, description, Icon] = metadata[screen]
  return <FacultyPortalLayout title={title}><main className="portal-page fc-page"><header className="fc-heading"><div><h1><Icon aria-hidden="true" />{title}</h1><p>{description}</p></div><div className="fc-summary-anchor" ref={setSummaryTarget} /></header>{screen === 'materials' && <div className="fc-sample" role="note">Sample records for workflow testing. Changes are saved in this browser for your account; they are not sent to the college system.</div>}<SummaryTarget.Provider value={summaryTarget}>{screen === 'events' ? <Events /> : screen === 'placements' ? <Placements /> : <Materials />}</SummaryTarget.Provider></main></FacultyPortalLayout>
}
function Summary({ items }) { const target = useContext(SummaryTarget); const summary = <div className="fc-summary" aria-label="Workspace summary">{items.map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>; return target ? createPortal(summary, target) : summary }
function Pager({ page, count, setPage, total }) { return <footer className="fc-pager"><span>{total} matching records</span><nav aria-label="Workspace table pages"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>{page} / {count}</span><button disabled={page === count} onClick={() => setPage(page + 1)}>Next</button></nav></footer> }
function Events() {
  const { data = [], error, loading, notice, busy, act } = usePortalData(teachingService, 'getMeetings')
  const [notes, saveNotes] = useLocal('event-notes', {})
  const [query, setQuery] = useState(''), [type, setType] = useState('All'), [response, setResponse] = useState('All'), [selected, setSelected] = useState(null), [responseDraft, setResponseDraft] = useState(''), [note, setNote] = useState(''), [localNotice, setLocalNotice] = useState(''), [page, setPage] = useState(1)
  const meetings = (data || []).filter(row => row && row.id != null)
  const types = [...new Set(meetings.map(row => row.type).filter(Boolean))]
  const statusLabel = row => {
    const status = String(row.invitationStatus || '').toUpperCase()
    return ({ ACCEPTED: 'Accepted', TENTATIVE: 'Tentative', DECLINED: 'Declined' })[status] || 'Response needed'
  }
  const filtered = meetings.filter(row => (response === 'All' || statusLabel(row) === response) && (type === 'All' || row.type === type) && `${row.title || ''} ${row.venue || ''}`.toLowerCase().includes(query.toLowerCase()))
  const count = Math.max(1, Math.ceil(filtered.length / 3)), current = Math.min(page, count)
  const saveResponse = async () => {
    const ok = await act(() => teachingService.respondToMeeting(selected.id, responseDraft), 'Meeting response saved.')
    if (ok) setSelected(null)
  }
  return <>
    <Summary items={[["Gatherings", meetings.length], ['Accepted', meetings.filter(row => String(row.invitationStatus).toUpperCase() === 'ACCEPTED').length], ['Meetings', meetings.filter(row => String(row.type).toLowerCase() === 'meeting').length], ['Action notes', Object.values(notes).filter(Boolean).length]]} />
    <Feedback notice={notice || localNotice} error={error} />
    <section className="fc-card">
      <div className="fc-toolbar">
        <label className="fc-search"><FiSearch /><input aria-label="Search events" placeholder="Search meeting or venue..." value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} /></label>
        <select aria-label="Event category" value={type} onChange={e => { setType(e.target.value); setPage(1) }}><option>All</option>{types.map(value => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filter invitation response" value={response} onChange={e => { setResponse(e.target.value); setPage(1) }}>{['All', 'Response needed', 'Accepted', 'Tentative', 'Declined'].map(value => <option key={value}>{value}</option>)}</select>
      </div>
      {loading ? <p className="fc-empty" role="status">Loading meetings and events…</p> : <div className="fc-event-list">
        {filtered.slice((current - 1) * 3, current * 3).map(row => {
          const date = String(row.date || '').slice(0, 10)
          return <article key={row.id}>
            <div className="fc-event-date"><strong>{date.slice(8) || '—'}</strong><small>{date ? new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { month: 'short' }) : '—'}</small></div>
            <div className="fc-event-body"><span className="fc-pill">{row.type || 'Meeting'}</span><h2>{row.title || 'Untitled meeting'}</h2><p><FiMapPin /> {row.venue || 'Venue not provided'} · {row.startTime || ''}{row.endTime ? ` – ${row.endTime}` : ''}</p><p>{row.status || 'Scheduled'}</p></div>
            <div className="fc-event-actions">
              <span className="fc-pill">{statusLabel(row)}</span>
              <TableActionsGroup><TableActionButton type="view" ariaLabel={`View details for ${row.title || 'Untitled meeting'}`} onClick={() => { setSelected(row); setResponseDraft(String(row.invitationStatus || '').toUpperCase()); setNote(notes[row.id] || ''); setLocalNotice('') }} /></TableActionsGroup>
            </div>
          </article>
        })}
        {!filtered.length && <p className="fc-empty">{error ? 'Meetings and events could not be loaded.' : 'No meetings or events available.'}</p>}
      </div>}
      <Pager page={current} count={count} setPage={setPage} total={filtered.length} />
    </section>
    {selected && <PortalDialog title={selected.title || 'Meeting details'} onClose={() => setSelected(null)}>
      <p>{selected.description || 'No description provided.'}</p>
      <p>{selected.date || 'Date not provided'} · {selected.startTime || ''}{selected.endTime ? ` – ${selected.endTime}` : ''} · {selected.venue || 'Venue not provided'}</p>
      <button type="button" onClick={() => { try { downloadText(eventCalendar({ ...selected, time: selected.startTime }), `${selected.id}.ics`, 'text/calendar;charset=utf-8') } catch (e) { setLocalNotice(e.message) } }}>Add to calendar</button>
      <Field label="Your response"><select value={responseDraft} disabled={busy} onChange={e => setResponseDraft(e.target.value)}><option value="">Choose response</option><option value="ACCEPTED">Accepted</option><option value="TENTATIVE">Tentative</option><option value="DECLINED">Declined</option></select></Field>
      <Field label="My action notes"><textarea rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder="Tasks and follow-ups from this meeting..." /></Field>
      <Feedback error={error} />
      <div className="portal-actions">
        <button type="button" onClick={() => setSelected(null)}>Close</button>
        <button type="button" onClick={() => { saveNotes({ ...notes, [selected.id]: note.trim() }); setLocalNotice('Meeting note saved in this browser.'); setSelected(null) }}>Save note</button>
        <button className="primary" disabled={busy || !responseDraft} onClick={saveResponse}>Save response</button>
      </div>
    </PortalDialog>}
  </>
}
function Placements() {
  const { data = [], error, loading } = usePortalData(teachingService, 'getPlacements')
  const { data: mentoring = [], loading: mentoringLoading, error: mentoringError } = usePortalData(teachingService, 'getPlacementMentoring')
  const [tab, setTab] = useState('drives'), [query, setQuery] = useState(''), [selected, setSelected] = useState(null), [statusOverrides, setStatusOverrides] = useState({})
  const preparationStatus = row => statusOverrides[row.id] || row.preparationStatus || 'NOT_STARTED'
  const completedMentoring = (mentoring || []).filter(row => preparationStatus(row) === 'COMPLETED_PREPARATION')
  const drives = (data || []).filter(row => row && row.id != null)
  const filtered = drives.filter(row => `${row.driveName || ''} ${row.jobTitle || ''} ${row.venue || ''}`.toLowerCase().includes(query.toLowerCase()))
  const fmt = value => value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
  return <>
    <Summary items={[["Drives", drives.length], ['Upcoming', drives.filter(row => row.driveStartAt && new Date(row.driveStartAt) >= new Date()).length], ['In progress', drives.filter(row => String(row.status).toUpperCase() === 'ONGOING').length], ['Completed', drives.filter(row => String(row.status).toUpperCase() === 'COMPLETED').length]]} />
    <Feedback error={error} />
    <section className="fc-card">
      <div className="fc-toolbar">
        <div className="fc-toolbar-controls">
          <div className="fc-tabs">{[['drives', 'Placement drives'], ['mentoring', 'Student mentoring']].map(([key, label]) => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
          <button onClick={() => {
            const completed = completedMentoring
            const csv = [['Student Name', 'Roll Number', 'Branch', 'Percentage', 'CGPA', 'Total Backlogs'], ...completed.map(row => [row.name, row.roll, row.branch, row.percentage, row.cgpa, row.totalBacklogs])].map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
            downloadText(csv, 'placement-mentoring.csv', 'text/csv;charset=utf-8')
          }} disabled={!completedMentoring.length}>Export mentoring</button>
        </div>
        <label className="fc-search"><FiSearch /><input aria-label="Search placement records" placeholder="Search drive or role..." value={query} onChange={e => setQuery(e.target.value)} /></label>
      </div>
      {tab === 'drives' ? <>
        <div className="fc-table-wrap fc-placement-table">
          <table>
            <thead><tr>{['Drive / Role', 'Start', 'End', 'Venue', 'Status', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>{filtered.map(row => <tr key={row.id}>
              <td><strong>{row.driveName || 'Untitled drive'}</strong><small>{row.jobTitle || ''}</small></td>
              <td>{fmt(row.driveStartAt)}</td><td>{fmt(row.driveEndAt)}</td><td>{row.venue || '—'}</td>
              <td><span className="fc-pill">{row.status || '—'}</span></td>
              <td><TableActionsGroup><TableActionButton type="view" ariaLabel={`View placement drive ${row.driveName || 'Untitled drive'}`} onClick={() => setSelected(row)} /></TableActionsGroup></td>
            </tr>)}</tbody>
          </table>
          {loading ? <p className="fc-empty" role="status">Loading placement drives…</p> : !filtered.length && <p className="fc-empty">{error ? 'Placement drives could not be loaded.' : 'No placement drives available.'}</p>}
        </div>
        <p className="fc-footnote">Drive records are provided by the placement cell.</p>
      </> : <div className="fc-table-wrap fc-placement-table fc-mentoring-table">
        <table><thead><tr>{['Student Name', 'Roll Number', 'Branch', 'Backlogs', 'Total', 'Percentage', 'CGPA', 'Preparation Status', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{(mentoring || []).filter(row => `${row.name || ''} ${row.roll || ''}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.id}>
            <td><strong>{row.name || '—'}</strong></td><td>{row.roll || '—'}</td><td>{row.branch || '—'}</td>
            <td><span className="fc-pill">{Number(row.totalBacklogs) > 0 ? 'Active Backlogs' : 'No Backlogs'}</span></td><td>{row.totalBacklogs ?? '—'}</td>
            <td>{row.percentage ?? '—'}</td><td>{row.cgpa ?? '—'}</td>
            <td><select value={preparationStatus(row)} onChange={async event => { const status = event.target.value; await teachingService.updatePlacementMentoringStatus(row.id, status); setStatusOverrides(previous => ({ ...previous, [row.id]: status })) }}><option value="NOT_STARTED">Not Started</option><option value="IN_PROGRESS">In Progress</option><option value="COMPLETED_PREPARATION">Completed Preparation</option></select></td>
            <td><TableActionsGroup><TableActionButton type="view" ariaLabel={`View ${row.name || 'student'}`} onClick={() => setSelected(row)} /></TableActionsGroup></td>
          </tr>)}</tbody></table>
        {(mentoringLoading || mentoringError || !(mentoring || []).length) && <p className="fc-empty">{mentoringLoading ? 'Loading mentoring students…' : mentoringError ? 'Mentoring students could not be loaded.' : 'No students are assigned to you.'}</p>}
      </div>}
    </section>
    {selected && <PortalDialog title={selected.driveName || 'Drive details'} onClose={() => setSelected(null)}>
      <p><strong>{selected.jobTitle || 'Role not provided'}</strong></p>
      <p>{fmt(selected.driveStartAt)} – {fmt(selected.driveEndAt)}</p>
      <p>{selected.venue || 'Venue not provided'}</p>
      <p>Status: {selected.status || 'Not provided'}</p>
    </PortalDialog>}
  </>
}function Materials() {
  const [resources, saveResources] = useLocal('materials', initialResources), [query, setQuery] = useState(''), [subject, setSubject] = useState('All'), [open, setOpen] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState(''), [page, setPage] = useState(1)
  const blank = { title: '', subject: 'Electrical Circuits', section: 'Section A', type: 'Reading', url: '', note: '' }, [form, setForm] = useState(blank)
  const filtered = resources.filter(row => (subject === 'All' || row.subject === subject) && `${row.title} ${row.subject}`.toLowerCase().includes(query.toLowerCase()))
  const count = Math.max(1, Math.ceil(filtered.length / 5)), current = Math.min(page, count)
  return <><Summary items={[["Resources", resources.length], ['Subjects', new Set(resources.map(r => r.subject)).size], ['Reading links', resources.filter(r => r.type === 'Reading').length], ['Reference links', resources.filter(r => r.type === 'Reference').length]]} /><Feedback notice={notice} error={error} /><section className="fc-card"><div className="fc-toolbar"><label className="fc-search"><FiSearch /><input aria-label="Search study materials" placeholder="Search resource or subject..." value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} /></label><select aria-label="Filter material subject" value={subject} onChange={e => { setSubject(e.target.value); setPage(1) }}>{['All', ...new Set(resources.map(r => r.subject))].map(v => <option key={v}>{v}</option>)}</select><button className="primary" onClick={() => { setForm(blank); setOpen(true); setError('') }}><FiPlus /> Add resource</button></div><div className="fc-table-wrap"><table><thead><tr>{['Resource', 'Subject / Section', 'Type', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{filtered.slice((current - 1) * 5, current * 5).map(row => <tr key={row.id}><td><strong>{row.title}</strong><small>{row.note}</small></td><td>{row.subject}<small>{row.section}</small></td><td><span className="fc-pill">{row.type}</span></td><td><a className="fc-resource-link" href={row.url} target="_blank" rel="noopener noreferrer">Open resource</a></td></tr>)}</tbody></table>{!filtered.length && <p className="fc-empty">No matching resources. Add a resource or change your filters.</p>}</div><Pager page={current} count={count} total={filtered.length} setPage={setPage} /></section>{open && <PortalDialog title="Add subject resource" onClose={() => setOpen(false)}><form onSubmit={e => { e.preventDefault(); try { const url = new URL(form.url); if (!['https:', 'http:'].includes(url.protocol)) throw Error('Use an HTTP or HTTPS resource URL.'); saveResources([...resources, { ...form, title: form.title.trim(), url: url.href, id: crypto.randomUUID() }]); setNotice('Resource link saved locally.'); setOpen(false); setError('') } catch (e) { setError(e.message || 'Resource could not be saved.') } }}><Field label="Resource title"><input required maxLength={120} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field><Field label="Subject"><select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })}>{['Electrical Circuits', 'Data Structures', 'Programming Laboratory'].map(v => <option key={v}>{v}</option>)}</select></Field><Field label="Resource type"><select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{['Reading', 'Reference', 'Assignment', 'Lab manual', 'Video'].map(v => <option key={v}>{v}</option>)}</select></Field><Field label="Resource URL"><input type="url" required value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></Field><Field label="Instructions for students"><textarea rows={3} maxLength={500} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></Field><Feedback error={error} /><div className="portal-actions"><button type="button" onClick={() => setOpen(false)}>Cancel</button><button className="primary">Save resource</button></div></form></PortalDialog>}</>
}
