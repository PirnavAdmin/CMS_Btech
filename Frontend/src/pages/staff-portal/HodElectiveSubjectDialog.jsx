import { useEffect, useRef, useState } from 'react'
import { subjectApi } from '../../api/apiEndpoints'
import { subjectApiPayload } from '../../utils/subjectApiData'
import { subjectTypeOptions } from '../../utils/subjectTypes'

export default function HodElectiveSubjectDialog({ scope, existing, onCreated, onClose }) {
  const dialog = useRef(null)
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [unconfirmed, setUnconfirmed] = useState(false)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  async function save(event) {
    event.preventDefault()
    if (pending.current || unconfirmed) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const payload = subjectApiPayload({ ...fields, ...scope, electiveType: 'Elective', status: 'Active' })
    if (!payload.subjectName || !payload.subjectCode) return setError('Enter a subject name and code.')
    if (existing.some(row => String(row.subjectCode || '').trim().toLowerCase() === payload.subjectCode.toLowerCase())) {
      return setError('This code already exists. Choose the existing subject or use a different code.')
    }
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const saved = await subjectApi.create(payload)
      const subjectId = Number(saved?.subjectId ?? saved?.id)
      if (!Number.isSafeInteger(subjectId) || subjectId < 1) {
        setUnconfirmed(true)
        setError('Subject ID unavailable. Refresh the subject list before trying again.')
        return
      }
      onCreated({ ...payload, ...saved, subjectId })
    } catch (reason) {
      setError(reason?.status === 403
        ? 'Subject creation is unavailable for your account. Ask Admin for Subjects Create permission.'
        : reason?.backendMessage || reason?.message || 'Could not create this elective subject.')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <dialog className="hod-subject-dialog" ref={dialog} aria-labelledby="hod-new-subject"
    onCancel={event => { event.preventDefault(); if (!pending.current) onClose() }}>
    <form onSubmit={save}>
      <span className="hod-status">Elective only</span>
      <h2 id="hod-new-subject">Add Elective Subject</h2>
      <p>{scope.branchName} · {scope.semesterName} · {scope.yearName}</p>
      <div className="hod-elective-form-grid">
        <label>Subject code<input name="subjectCode" required maxLength={50} placeholder="CS501E" /></label>
        <label>Subject name<input name="subjectName" required maxLength={255} placeholder="Cloud Computing" /></label>
        <label>Subject type<select name="subjectType">{subjectTypeOptions().map(type =>
          <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
        <label>Credits<input name="credits" required type="number" min="0" max="999.99" step="0.01" /></label>
      </div>
      <p>Saving creates the subject in the college directory and adds it to this draft. Assign faculty and seats before saving the group.</p>
      {error && <p className="hod-form-error" role="alert">{error}</p>}
      <div className="hod-elective-actions">
        <button className="hod-secondary" type="button" disabled={saving} onClick={onClose}>Cancel</button>
        <button className="hod-primary" disabled={saving || unconfirmed}>{saving ? 'Saving…' : 'Save Subject'}</button>
      </div>
    </form>
  </dialog>
}
