import React, { useState } from 'react'
import { roomApi } from '../api/apiEndpoints'
import { selectedCollegeId } from '../utils/collegeScope.js'

export default function LabSubjectMappings({ room }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const id = room.classroomId ?? room.id
  const college = selectedCollegeId()
  const load = async () => {
    setOpen(true); setBusy(true); setError(''); setMessage(''); setRows(null)
    try {
      const data = await roomApi.getLabSubjects(id, college)
      if (!Array.isArray(data)) throw new Error('Invalid laboratory subject response.')
      setRows(data)
    } catch (e) { setError(e.message || 'Could not load subjects.') }
    finally { setBusy(false) }
  }
  const save = async () => {
    setBusy(true); setError(''); setMessage('')
    try {
      if (String(selectedCollegeId()) !== String(college)) throw new Error('College changed. Reload mappings.')
      const mappings = rows.filter(r => r.selected).map(({ sectionId, subjectId }) => ({ sectionId, subjectId }))
      const saved = await roomApi.saveLabSubjects(id, college, mappings)
      if (!Array.isArray(saved)) throw new Error('Server did not confirm mappings.')
      const confirmed = saved.filter(r => r.selected)
      if (confirmed.length !== mappings.length || mappings.some(m => !confirmed.some(r => r.sectionId === m.sectionId && r.subjectId === m.subjectId))) throw new Error('Saved mappings did not match the selection. Reload and verify.')
      setRows(saved); setMessage('Laboratory subject mappings saved.')
    } catch (e) { setError(e.message || 'Save failed.') }
    finally { setBusy(false) }
  }
  if (!open) return <button type="button" className="rooms-allocate-action-btn" onClick={load}>Manage Lab Subjects</button>
  return <section style={{textAlign:'left', minWidth:200, maxWidth:380}} aria-label="Laboratory subject mappings">
    <strong>Section-wise lab subjects</strong>
    <p>Choose practical subjects this lab supports for each allocated section.</p>
    {busy && <p role="status">Loading or saving…</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {rows && !rows.length && <p>No eligible practical subjects. Assign sections and configure curriculum first.</p>}
    <div style={{maxHeight:240, overflowY:'auto'}}>{rows?.map((r,i) => <label key={`${r.sectionId}:${r.subjectId}`} style={{display:'block', padding:'6px 0'}}>
      <input type="checkbox" checked={!!r.selected} disabled={busy} onChange={e => setRows(old => old.map((x,j) => j===i ? {...x, selected:e.target.checked} : x))}/> {r.sectionCode} — {r.subjectCode} {r.subjectName}
    </label>)}</div>
    <button type="button" disabled={busy || !rows} onClick={save}>Save subjects</button>{' '}
    <button type="button" disabled={busy} onClick={load}>Reload</button>{' '}
    <button type="button" disabled={busy} onClick={() => setOpen(false)}>Close</button>
  </section>
}
