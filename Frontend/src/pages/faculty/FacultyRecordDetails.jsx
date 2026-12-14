import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { FiActivity, FiArrowRight, FiCheck, FiClock, FiExternalLink, FiFileText, FiTrash2, FiUploadCloud, FiUser, FiX } from 'react-icons/fi'
import StatusBadge from '../../components/StatusBadge'
import facultyService, { resolveFacultyPhoto } from '../../services/facultyService'
import './FacultyRecordDetails.css'

const sections = [
  ['profile', 'Profile', FiUser],
  ['documents', 'Documents', FiFileText],
  ['employment', 'Employment', FiActivity],
]
const documentTypes = ['Certificate', 'Degree', 'Experience', 'ID Proof', 'Resume', 'Joining Letter', 'Other']
const documentExtensions = ['.pdf', '.jpg', '.jpeg', '.png']
const maxDocumentSize = 5 * 1024 * 1024
const statusOptions = { ACTIVE: 'Active', INACTIVE: 'Inactive' }
const documentId = row => row.facultyDocumentId ?? row.documentId ?? row.id
const fileTitle = file => file?.name.replace(/\.[^.]+$/, '').slice(0, 250)
const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const timestampFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function DateLabel({ value, includeTime = false }) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return <time dateTime={date.toISOString()}>{(includeTime ? timestampFormat : dayFormat).format(date)}</time>
}

function fileSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || bytes == null || bytes === '') return ''
  const size = Number(bytes)
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB'
  return (size / (1024 * 1024)).toFixed(1) + ' MB'
}

export function FacultyRecordDetails({ identity, children, documents, employment }) {
  const id = useId()
  const tabRefs = useRef([])
  const scroller = useRef(null)
  const [active, setActive] = useState(0)
  const [visited, setVisited] = useState({ profile: true })
  const panels = [children, documents, employment]

  const select = index => {
    if (index === active) return
    setVisited(current => ({ ...current, [sections[index][0]]: true }))
    setActive(index)
    scroller.current.scrollTop = 0
  }

  const navigateTabs = event => {
    const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    let next
    if (offset) next = (active + offset + sections.length) % sections.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = sections.length - 1
    else return
    event.preventDefault()
    select(next)
    tabRefs.current[next]?.focus()
  }

  return <div className="faculty-record">
    {identity}
    <div className="faculty-record__tabs" role="tablist" aria-label="Faculty record sections" onKeyDown={navigateTabs}>
      {sections.map(([key, label, Icon], index) => <button
        key={key} ref={button => { tabRefs.current[index] = button }}
        type="button" role="tab" id={id + '-' + key + '-tab'} aria-controls={id + '-' + key}
        aria-selected={active === index} tabIndex={active === index ? 0 : -1} onClick={() => select(index)}>
        <Icon aria-hidden="true" />{label}
      </button>)}
    </div>
    <div className="faculty-record__scroll" ref={scroller}>
      {sections.map(([key], index) => <div key={key} id={id + '-' + key} role="tabpanel"
        aria-labelledby={id + '-' + key + '-tab'} tabIndex={0} hidden={index !== active}
        className="faculty-record__panel">
        {visited[key] && panels[index]}
      </div>)}
    </div>
  </div>
}

function useRecordList(id, fetchRows) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef(0)
  const load = useCallback(async () => {
    const version = ++request.current
    setLoading(true)
    setError('')
    try {
      const result = await fetchRows(id)
      if (version === request.current) setRows(Array.isArray(result) ? result : [])
    } catch (reason) {
      if (version === request.current) setError(reason?.message || 'Could not load these records.')
    } finally {
      if (version === request.current) setLoading(false)
    }
  }, [id, fetchRows])

  useEffect(() => {
    setRows([])
    load()
    return () => { request.current += 1 }
  }, [load])
  return { rows, setRows, loading, error, load }
}

function CollectionFeedback({ collection, label, children }) {
  return <>
    {collection.loading && <p className="faculty-record__feedback" role="status">Loading {label}…</p>}
    {collection.error && <div className="faculty-record__feedback" data-error>
      <p role="alert">{collection.error}</p>
      <button type="button" className="erp-btn erp-btn--secondary" onClick={collection.load}>Retry {label}</button>
    </div>}
    {children}
  </>
}

function ActionFeedback({ feedback }) {
  if (!feedback) return null
  return <p className="faculty-record__feedback" data-error={feedback.error || undefined} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>
}

export function FacultyDocuments({ facultyId, canEdit = false }) {
  const collection = useRecordList(facultyId, facultyService.getDocuments)
  const fileInput = useRef(null)
  const operation = useRef(false)
  const id = useId()
  const [file, setFile] = useState(null)
  const [name, setName] = useState('')
  const [type, setType] = useState(documentTypes[0])
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState('')
  const [dragging, setDragging] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const chooseFile = next => {
    if (!next || operation.current) return
    const extension = next.name.slice(next.name.lastIndexOf('.')).toLowerCase()
    const error = !documentExtensions.includes(extension) ? 'Choose a PDF, JPG, JPEG or PNG file.'
      : next.size === 0 ? 'This file is empty. Choose another file.'
        : next.size > maxDocumentSize ? 'Choose a file that is 5 MB or smaller.' : ''
    if (error) {
      setFeedback({ error: true, message: error })
      return
    }
    setFile(next)
    setName(current => current.trim() && current !== fileTitle(file) ? current : fileTitle(next))
    setFeedback(null)
  }

  const clearFile = () => {
    if (name === fileTitle(file)) setName('')
    setFile(null)
    setFeedback(null)
  }

  const perform = async (action, write, complete, success) => {
    if (!canEdit || operation.current) return
    operation.current = true
    setBusy(action)
    setFeedback(null)
    try {
      const result = await write()
      complete(result)
      setFeedback({ message: success })
      await collection.load()
    } catch (reason) {
      setFeedback({ error: true, message: reason?.message || 'The document could not be saved. Try again.' })
    } finally {
      operation.current = false
      setBusy('')
    }
  }

  const upload = event => {
    event.preventDefault()
    if (!file || !name.trim()) return
    return perform('upload', () => facultyService.uploadDocument(facultyId, file, { DocumentName: name.trim(), DocumentType: type }), saved => {
      if (saved && documentId(saved) != null) collection.setRows(current => [saved, ...current.filter(row => documentId(row) !== documentId(saved))])
      setFile(null)
      setName('')
    }, 'Document uploaded.')
  }

  const remove = id => perform('delete', () => facultyService.deleteDocument(id), () => {
    collection.setRows(current => current.filter(row => documentId(row) !== id))
    setPending(null)
  }, 'Document removed.')

  return <section className="faculty-record__section" aria-labelledby={id + '-documents'}>
    <div className="faculty-record__section-heading">
      <h2 id={id + '-documents'}>Uploaded documents</h2>
      {!collection.loading && !collection.error && <span>{collection.rows.length} {collection.rows.length === 1 ? 'file' : 'files'}</span>}
    </div>
    {canEdit && <form className="faculty-record__card fm-doc-upload-grid" onSubmit={upload}>
      <div className="faculty-record__upload-heading">
        <span className="faculty-record__mark"><FiUploadCloud aria-hidden="true" /></span>
        <div><h3>Add a document</h3><p id={id + '-limits'}>PDF, JPG, JPEG or PNG · up to 5 MB</p></div>
      </div>
      <div className="faculty-record__fields">
        <label><span>Document Title</span><input required maxLength={250} placeholder="e.g. Degree certificate" value={name} disabled={Boolean(busy)} onChange={event => setName(event.target.value)} /></label>
        <label><span>Document Type</span><select value={type} disabled={Boolean(busy)} onChange={event => setType(event.target.value)}>
          {documentTypes.map(option => <option key={option}>{option}</option>)}
        </select></label>
      </div>
      <div className="faculty-record__drop" data-dragging={dragging && !busy}
        onDragOver={event => {
          if (!Array.from(event.dataTransfer.types).includes('Files')) return
          event.preventDefault()
          event.dataTransfer.dropEffect = operation.current ? 'none' : 'copy'
          if (!operation.current) setDragging(true)
        }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
        onDrop={event => {
          event.preventDefault()
          setDragging(false)
          if (operation.current) return
          if (event.dataTransfer.files.length > 1) setFeedback({ error: true, message: 'Choose one file per upload.' })
          else chooseFile(event.dataTransfer.files[0])
        }}>
        <input ref={fileInput} hidden type="file" accept={documentExtensions.join(',')} aria-label="Select File" disabled={Boolean(busy)}
          onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = '' }} />
        <div className="faculty-record__file-label" aria-live="polite">
          <strong>{file?.name || 'Drop a file here'}</strong>
          {file && <span>{fileSize(file.size)}</span>}
        </div>
        <div className="faculty-record__actions">
          <button type="button" className="erp-btn erp-btn--secondary" disabled={Boolean(busy)} aria-describedby={id + '-limits'} onClick={() => fileInput.current?.click()}>
            {file ? 'Replace file' : 'Browse files'}
          </button>
          {file && <button type="button" className="faculty-record__icon" aria-label="Clear selected file" disabled={Boolean(busy)} onClick={clearFile}><FiX aria-hidden="true" /></button>}
        </div>
      </div>
      <div className="faculty-record__form-action">
        <button type="submit" className="erp-btn erp-btn--primary" disabled={Boolean(busy) || !file || !name.trim()}>
          <FiUploadCloud aria-hidden="true" />{busy === 'upload' ? 'Uploading…' : 'Upload Document'}
        </button>
      </div>
    </form>}
    <ActionFeedback feedback={feedback} />
    <CollectionFeedback collection={collection} label="documents">
      {collection.rows.length > 0 ? <ul className="faculty-record__list">
        {collection.rows.map(row => {
          const key = documentId(row)
          const title = row.documentName ?? row.name ?? 'Faculty document'
          const link = resolveFacultyPhoto(row.fileUrl || row.documentUrl)
          const labelId = id + '-file-' + key
          return <li className="faculty-record__card faculty-record__document" key={key}>
            <div className="faculty-record__document-main">
              <span className="faculty-record__mark"><FiFileText aria-hidden="true" /></span>
              <div className="faculty-record__file-label">
                <strong id={labelId}>{title}</strong>
                <div className="faculty-record__metadata">
                  <span>{row.documentType ?? row.type ?? 'Document'}</span>
                  {fileSize(row.fileSize) && <span>{fileSize(row.fileSize)}</span>}
                  <DateLabel value={row.createdAt ?? row.uploadedOn} />
                </div>
              </div>
            </div>
            <div className="faculty-record__actions">
              {link && <a className="erp-btn erp-btn--secondary" href={link} target="_blank" rel="noreferrer" aria-describedby={labelId}>
                Preview <FiExternalLink aria-hidden="true" />
              </a>}
              {canEdit && key != null && pending !== key && <button type="button" className="faculty-record__icon"
                aria-label="Delete document" aria-describedby={labelId} disabled={Boolean(busy)} onClick={() => setPending(key)}>
                <FiTrash2 aria-hidden="true" />
              </button>}
            </div>
            {canEdit && key != null && pending === key && <div className="faculty-record__confirm" role="group" aria-label={'Remove ' + title}>
              <span>Remove this document?</span>
              <div className="faculty-record__actions">
                <button type="button" className="erp-btn erp-btn--secondary" disabled={Boolean(busy)} onClick={() => setPending(null)}>Cancel</button>
                <button type="button" className="erp-btn erp-btn--danger" disabled={Boolean(busy)} onClick={() => remove(key)}>{busy === 'delete' ? 'Deleting…' : 'Delete'}</button>
              </div>
            </div>}
          </li>
        })}
      </ul> : !collection.loading && !collection.error && <div className="faculty-record__empty">
        <span className="faculty-record__mark"><FiFileText aria-hidden="true" /></span>
        <p>No uploaded documents available for this faculty.</p>
      </div>}
    </CollectionFeedback>
  </section>
}

function persistedStatus(faculty) {
  const value = String(faculty.status ?? faculty.employmentStatus ?? '').trim().toUpperCase()
  if (['1', 'TRUE', 'ACTIVE', 'WORKING'].includes(value)) return 'ACTIVE'
  if (['0', 'FALSE', 'INACTIVE'].includes(value)) return 'INACTIVE'
  return ''
}

function statusLabel(value) {
  const normalized = String(value ?? '').toUpperCase()
  return statusOptions[normalized] || value
}

export function FacultyStatus({ faculty, onChanged, canEdit = false }) {
  const collection = useRecordList(faculty.id, facultyService.getStatusHistory)
  const operation = useRef(false)
  const id = useId()
  const [current, setCurrent] = useState(() => persistedStatus(faculty))
  const [status, setStatus] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const incoming = persistedStatus(faculty)
  useEffect(() => { setCurrent(incoming) }, [incoming])

  const save = async event => {
    event.preventDefault()
    if (!canEdit || operation.current || !statusOptions[status] || status === current || !reason.trim()) return
    operation.current = true
    setBusy(true)
    setFeedback(null)
    try {
      await facultyService.updateStatus(faculty.id, { status, reason: reason.trim() })
      setCurrent(status)
      setStatus('')
      setReason('')
      setFeedback({ message: 'Status updated.' })
      onChanged?.(status)
      await collection.load()
    } catch (error) {
      setFeedback({ error: true, message: error?.message || 'The status could not be updated. Try again.' })
    } finally {
      operation.current = false
      setBusy(false)
    }
  }

  return <section className="faculty-record__section" aria-labelledby={id + '-employment'}>
    <div className="faculty-record__section-heading">
      <h2 id={id + '-employment'}>Employment status</h2>
      <div className="faculty-record__actions"><span>Current status</span><StatusBadge value={statusLabel(current) || faculty.employmentStatus || 'Unknown'} /></div>
    </div>
    {canEdit && <form className="faculty-record__card fm-status-form-grid" onSubmit={save}>
      <div className="faculty-record__fields">
        <label><span>Change Status</span><select required value={status} disabled={busy} onChange={event => setStatus(event.target.value)}>
          <option value="">Choose a status</option>
          {Object.entries(statusOptions).map(([value, label]) => <option key={value} value={value} disabled={value === current}>{label}</option>)}
        </select></label>
        <label><span>Reason for Status Change</span><textarea required maxLength={500} rows={2} value={reason} disabled={busy}
          placeholder="Add a reason for the status history" onChange={event => setReason(event.target.value)} /></label>
      </div>
      <ActionFeedback feedback={feedback} />
      <div className="faculty-record__form-action">
        <button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !status || status === current || !reason.trim()}>
          <FiCheck aria-hidden="true" />{busy ? 'Updating…' : 'Update Status'}
        </button>
      </div>
    </form>}
    <section className="faculty-record__section" aria-labelledby={id + '-history'}>
      <div className="faculty-record__section-heading"><h3 id={id + '-history'}>Status history</h3></div>
      <CollectionFeedback collection={collection} label="history">
        {collection.rows.length > 0 ? <ol className="faculty-record__list faculty-record__timeline">
          {collection.rows.map((row, index) => <li className="faculty-record__card faculty-record__event" key={row.facultyStatusHistoryId ?? row.statusHistoryId ?? row.id ?? index}>
            <div className="faculty-record__event-heading">
              <div className="faculty-record__actions">
                {row.oldStatus && <><StatusBadge value={statusLabel(row.oldStatus)} /><FiArrowRight aria-hidden="true" /></>}
                <StatusBadge value={statusLabel(row.newStatus ?? row.status)} />
              </div>
              <DateLabel value={row.changedAt ?? row.createdAt} includeTime />
            </div>
            {row.reason && <p>{row.reason}</p>}
          </li>)}
        </ol> : !collection.loading && !collection.error && <div className="faculty-record__empty">
          <span className="faculty-record__mark"><FiClock aria-hidden="true" /></span><p>No status changes recorded.</p>
        </div>}
      </CollectionFeedback>
    </section>
  </section>
}
