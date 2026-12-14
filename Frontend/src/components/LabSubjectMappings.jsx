import React, { useId, useRef, useState } from 'react'
import { FiBookOpen, FiCheck, FiRotateCcw, FiUsers, FiX } from 'react-icons/fi'
import { roomApi } from '../api/apiEndpoints'
import { selectedCollegeId } from '../utils/collegeScope.js'

export default function LabSubjectMappings({ room }) {
  const isSeminarHall = /seminar\s*hall/i.test(room?.roomType || '')
  const dialog = useRef(null)
  const titleId = useId()
  const [college, setCollege] = useState(null)
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const id = room.classroomId ?? room.id
  const load = async () => {
    const activeCollege = selectedCollegeId()
    setCollege(activeCollege)
    setBusy(true)
    setError('')
    setMessage('')
    setRows(null)
    try {
      const data = await roomApi.getLabSubjects(id, activeCollege)
      if (!Array.isArray(data)) throw new Error('Invalid laboratory subject response.')
      setRows(data)
    } catch (e) { setError(e.message || 'Could not load subjects.') }
    finally { setBusy(false) }
  }
  const save = async event => {
    event.preventDefault()
    if (busy || !rows?.length) return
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
  const open = () => {
    dialog.current.showModal()
    load()
  }
  const close = () => {
    if (!busy) dialog.current.close()
  }

  return <>
    <button type="button" className="rooms-lab-action-btn" aria-haspopup="dialog" onClick={open}>
      <FiBookOpen aria-hidden="true" /> Manage Subjects
    </button>
    <dialog
      ref={dialog}
      className="rooms-modal-card rooms-allocate-modal rooms-subject-dialog"
      aria-labelledby={titleId}
      onCancel={event => { if (busy) event.preventDefault() }}
      onClick={event => { if (event.target === event.currentTarget) close() }}
    >
      <div className="rooms-modal-header">
        <div className="rooms-modal-header-icon"><FiBookOpen aria-hidden="true" /></div>
        <div>
          <h3 className="rooms-modal-title" id={titleId}>{isSeminarHall ? 'Manage Seminar Hall Subjects' : 'Manage Lab Subjects'}</h3>
          <p className="rooms-modal-subtitle">{isSeminarHall ? 'Choose theory or practical subjects this seminar hall supports for each allocated section.' : 'Choose the practical subjects this lab supports for each allocated section.'}</p>
        </div>
        <button type="button" className="rooms-modal-close" aria-label="Close lab subjects dialog" disabled={busy} onClick={close}><FiX /></button>
      </div>
      <form onSubmit={save}>
        <div className="rooms-modal-body">
          <div className="rooms-room-preview-box">
            <div className="rooms-preview-left">
              <span className="room-code-badge">{room.roomNumber}</span>
              <strong>{room.roomName}</strong>
            </div>
            <div className="room-preview-meta">
              <span>{room.buildingBlock} | {room.floor}</span>
              <span><FiUsers /> Capacity: {room.capacity} Seats</span>
            </div>
          </div>
          {busy && <p role="status">{rows ? 'Saving subjects…' : 'Loading subjects…'}</p>}
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          {rows?.length === 0 && <p>No eligible {isSeminarHall ? 'theory or practical' : 'practical'} subjects. Assign sections and configure curriculum first.</p>}
          {rows?.length > 0 && (
            <fieldset className="rooms-subject-options" disabled={busy}>
              <legend>Section-wise {isSeminarHall ? 'seminar hall subjects' : 'lab subjects'} ({rows.filter(row => row.selected).length} selected)</legend>
              {rows.map(row => (
                <label key={`${row.sectionId}:${row.subjectId}`}>
                  <input type="checkbox" checked={!!row.selected} onChange={event => {
                    const selected = event.target.checked
                    setRows(previous => previous.map(option => option === row ? { ...option, selected } : option))
                  }} />
                  <span><strong>{row.sectionCode}</strong> · {row.subjectCode} {row.subjectName}</span>
                </label>
              ))}
            </fieldset>
          )}
        </div>
        <div className="rooms-modal-footer">
          <button type="button" className="rooms-cancel-btn" disabled={busy} onClick={load}><FiRotateCcw /> Reload</button>
          <button type="button" className="rooms-cancel-btn" disabled={busy} onClick={close}>Close</button>
          <button type="submit" className="rooms-submit-btn" disabled={busy || !rows?.length}><FiCheck /> Save Subjects</button>
        </div>
      </form>
    </dialog>
  </>
}
