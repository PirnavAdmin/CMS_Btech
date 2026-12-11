import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Archive, BookOpenCheck, CheckCircle2, Circle, Clock3, Download, Eye, FileSpreadsheet, FileText, Info, MoreVertical, Pencil, Plus, Replace, Upload, X } from 'lucide-react'
import { formatFileSize, SYLLABUS_MAX_FILE_SIZE } from './syllabusFiles.js'
import SyllabusDialog from './SyllabusDialog.jsx'
import SyllabusFileDropzone from './SyllabusFileDropzone.jsx'

export default function SubjectSyllabusTable({ rows, hasMappings, loading, error, heading, tabs, bulkRequest = 0, onBulkSelection, onRetry, canCreate, canEdit, canUpload, canDownload, canPublish, canArchive, onCreate, onUpload, onView, onEdit, onDownload, onDocument, onReplace, onPublish, onArchive, onHistory, onBatch, onBatchComplete }) {
  const [selected, setSelected] = useState(new Set())
  const [batch, setBatch] = useState('')
  const openBatch = (mode, subjects) => setBatch({ mode, subjects })
  const checked = rows.filter(row => selected.has(row.id))
  const uploadRows = canUpload && !loading && !error ? checked.filter(row => !row.unavailable) : []
  const requestedBulk = useRef(0)
  useEffect(() => { onBulkSelection?.(uploadRows.length) }, [onBulkSelection, uploadRows.length])
  useEffect(() => {
    if (!bulkRequest) { requestedBulk.current = 0; return }
    if (bulkRequest === requestedBulk.current || !uploadRows.length) return
    requestedBulk.current = bulkRequest
    setBatch({ mode: 'upload', subjects: uploadRows })
  }, [bulkRequest, uploadRows])
  const toggle = id => setSelected(current => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const renderTable = () => {
    if (loading) return <div className="syllabus-loading-line" role="status">Loading mapped subjects…</div>
    if (error) return <div className="syllabus-inline-alert" role="alert">{error}{onRetry && <button type="button" onClick={onRetry}>Retry subjects</button>}</div>
    if (!rows.length) return hasMappings ? <div className="syllabus-empty syllabus-empty--compact"><strong>No subjects match the current filters.</strong></div> : <div className="syllabus-empty syllabus-empty--compact"><BookOpenCheck size={24} /><strong>No subjects are mapped to the selected semester. Please configure subjects in Subject Management.</strong><Link className="syllabus-btn syllabus-btn--secondary" to="/subject-management">Go to Subject Management</Link></div>
    return <div className="syllabus-subject-table-wrap">
      <table className="syllabus-subject-table">
        <thead><tr><th><input type="checkbox" aria-label="Select all subjects" checked={rows.length > 0 && checked.length === rows.length} onChange={event => setSelected(event.target.checked ? new Set(rows.map(row => row.id)) : new Set())} /></th><th>S.No</th><th>Subject Code</th><th>Subject Name</th><th>Credits</th><th>Syllabus Status</th><th>Syllabus Document</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}>
          <td><input type="checkbox" aria-label={'Select ' + row.name} checked={selected.has(row.id)} onChange={() => toggle(row.id)} /></td>
          <td data-label="No.">{index + 1}</td><td data-label="Subject code">{row.code}</td><td data-label="Subject name"><strong>{row.name}</strong></td><td data-label="Credits">{row.credits}</td>
          <td data-label="Syllabus status"><span className={'syllabus-status syllabus-status--' + row.status.toLowerCase().replace(/\s+/g, '-')}>{row.status === 'Published' ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}{row.status}</span></td>
          <td data-label="Syllabus Document">{row.documents.length ? <SubjectDocument file={row.documents[0]} extra={row.documents.length - 1} canOpen={canDownload} onOpen={onDocument} onMore={() => onView(row)} /> : <span aria-label={row.unavailable ? 'Unavailable' : 'Not Uploaded'}>&mdash;</span>}{row.documentFailed && <small className="syllabus-table-upload-error">Upload Failed</small>}</td>
          <td data-label="Actions"><div className="syllabus-inline-subject-actions">
            <button type="button" disabled={row.unavailable || !(row.target ? canEdit : canCreate)} onClick={() => row.content ? onEdit(row) : onCreate(row)}><Pencil size={14} />Create/Edit Syllabus</button>
            <button type="button" disabled={row.unavailable || !canUpload} onClick={() => onUpload(row)}><Upload size={14} />Upload Syllabus</button>
            <button type="button" aria-label={'View syllabus for ' + row.name} disabled={!row.content && !row.documents.length} onClick={() => onView(row)}><Eye size={15} /></button>
            <SubjectActions name={row.name} options={[
              (row.content || row.documents.length > 0) && ['Preview Syllabus', Eye, () => onView(row)],
              canDownload && row.documents.length > 0 && ['Download Document', Download, () => onDownload(row.documents[0], true)],
              canEdit && row.target && (row.target.documents || row.target.Documents || []).length > 0 && ['Replace Document', Replace, () => onReplace(row)],
              canPublish && row.publishable && ['Publish Syllabus', Upload, () => onPublish(row)],
              (row.target || row.archive) && ['Version History', Clock3, () => onHistory(row)],
              canArchive && row.target && ['Archive Syllabus', Archive, () => onArchive(row), 'is-danger'],
            ].filter(Boolean)} />
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>
  }
  return <section className="syllabus-subject-workspace" aria-label="Mapped subject syllabi">
    <div className="syllabus-subject-toolbar">
      {heading || <strong>{checked.length ? checked.length + ' selected' : rows.length + ' mapped subjects'}</strong>}
      <div>
        {canCreate && <button className="syllabus-btn syllabus-btn--secondary" type="button" disabled={!checked.some(row => !row.content && (!row.target || canEdit) && !row.unavailable)} onClick={() => openBatch('create', checked.filter(row => !row.content && (!row.target || canEdit) && !row.unavailable))}><Plus size={14} /> Create Syllabus (Batch)</button>}
        {canUpload && <button className="syllabus-btn syllabus-btn--primary" type="button" disabled={!checked.some(row => !row.unavailable)} onClick={() => openBatch('upload', checked.filter(row => !row.unavailable))}><Upload size={14} /> Upload Syllabus (Batch)</button>}
        {checked.length > 0 && canDownload && <button className="syllabus-btn syllabus-btn--secondary" type="button" disabled={!rows.some(row => row.documents.length)} onClick={() => openBatch('download', rows.filter(row => row.documents.length))}><Download size={14} /> Download All</button>}
        {checked.length > 0 && canPublish && <button className="syllabus-btn syllabus-btn--secondary" type="button" disabled={!checked.some(row => row.publishable)} onClick={() => openBatch('publish', checked.filter(row => row.publishable))}>Publish Selected</button>}
      </div>
    </div>
    {tabs}
    {renderTable()}
    {heading && <p className="syllabus-subject-note"><Info size={15} aria-hidden="true" /><span><strong>Note:</strong> Subjects are already created in Subject Management. Here you can create syllabus content and upload syllabus documents for each existing subject.</span></p>}
    {batch && <BatchDialog mode={batch.mode} rows={batch.subjects} onClose={() => setBatch('')} onBatch={onBatch} onBatchComplete={onBatchComplete} />}
  </section>
}

function SubjectActions({ name, options }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const menu = useRef(null)
  const id = useId()
  const visible = open && options.length > 0
  const close = () => { setOpen(false); trigger.current?.focus() }

  useLayoutEffect(() => {
    if (!visible) return
    const button = trigger.current
    const panel = menu.current
    const bounds = button.getBoundingClientRect()
    const spaceBelow = window.innerHeight - bounds.bottom - 16
    const spaceAbove = bounds.top - 16
    const above = panel.offsetHeight > spaceBelow && spaceAbove > spaceBelow
    panel.style.maxHeight = Math.min(390, Math.max(0, above ? spaceAbove : spaceBelow)) + 'px'
    panel.style.left = Math.max(8, Math.min(bounds.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8)) + 'px'
    panel.style.top = (above ? bounds.top - panel.offsetHeight - 8 : bounds.bottom + 8) + 'px'
    panel.querySelector('[role="menuitem"]')?.focus({ preventScroll: true })

    const dismissOutside = event => {
      if (!button.contains(event.target) && !panel.contains(event.target)) setOpen(false)
    }
    const dismissOnScroll = event => {
      if (event.target instanceof Node && panel.contains(event.target)) return
      if (panel.contains(document.activeElement)) button.focus({ preventScroll: true })
      setOpen(false)
    }
    const dismissOnResize = () => setOpen(false)
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('focusin', dismissOutside)
    window.addEventListener('scroll', dismissOnScroll, true)
    window.addEventListener('resize', dismissOnResize)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('focusin', dismissOutside)
      window.removeEventListener('scroll', dismissOnScroll, true)
      window.removeEventListener('resize', dismissOnResize)
    }
  }, [visible])

  const onMenuKey = event => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      close()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(menu.current.querySelectorAll('[role="menuitem"]'))
    const index = items.indexOf(document.activeElement)
    const next = { Home: 0, End: items.length - 1, ArrowDown: (index + 1) % items.length, ArrowUp: (index + items.length - 1) % items.length }
    items[next[event.key]]?.focus()
  }

  return <>
    <button ref={trigger} type="button" aria-label={'More actions for ' + name} aria-haspopup="menu" aria-expanded={visible}
      aria-controls={visible ? id : undefined} disabled={!options.length} onClick={() => setOpen(current => !current)}
      onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true) } }}>
      <MoreVertical size={15} aria-hidden="true" />
    </button>
    {visible && createPortal(
      <div ref={menu} id={id} className="syllabus-subject-actions__menu" role="menu" aria-label={'Syllabus actions for ' + name} onKeyDown={onMenuKey}>
        <div className="syllabus-subject-actions__context" aria-hidden="true">{name}</div>
        {options.map(([label, Icon, action, className]) => <button key={label} type="button" role="menuitem" tabIndex={-1} className={className}
          onClick={() => { close(); action() }}><Icon size={15} aria-hidden="true" />{label}</button>)}
      </div>, document.body)}
  </>
}

function SubjectDocument({ file, extra, canOpen, onOpen, onMore }) {
  const name = file.fileName || file.FileName || file.name || 'Document'
  const size = file.fileSize ?? file.FileSize
  const extension = name.split('.').pop()?.toLowerCase()
  const Icon = ['xls', 'xlsx', 'csv', 'ods'].includes(extension) ? FileSpreadsheet : FileText
  const content = <><Icon size={20} data-format={extension} aria-hidden="true" /><span><strong>{name}</strong>{size != null && <small>({formatFileSize(size)})</small>}</span></>
  return <div className="syllabus-table-document">{canOpen ? <button className="syllabus-table-file" type="button" onClick={() => onOpen(file)}>{content}</button> : <span className="syllabus-table-file">{content}</span>}{extra > 0 && <button type="button" className="syllabus-table-more-files" aria-label={'View ' + extra + ' more documents'} onClick={onMore}>+{extra}</button>}</div>
}

const operationLabels = { create: 'Create Syllabus (Batch)', upload: 'Upload Syllabus (Batch)', download: 'Download All', publish: 'Publish Selected' }
const operationIcons = { create: Plus, upload: Upload, download: Download, publish: BookOpenCheck }
const operationHelp = {
  create: 'Enter the syllabus details for each selected subject.',
  upload: 'Add documents under the subject they belong to.',
  download: 'Review the syllabus documents included in this download.',
  publish: 'Review the drafts that will become visible to eligible faculty and students.',
}
const countLabel = (count, label) => count + ' ' + label + (count === 1 ? '' : 's')

function BatchDialog({ mode, rows, onClose, onBatch, onBatchComplete }) {
  const [entries, setEntries] = useState({})
  const [confirmed, setConfirmed] = useState(false)
  const [running, setRunning] = useState(false)
  const inProgress = useRef(false)
  const [results, setResults] = useState({})
  const title = operationLabels[mode]
  const Icon = operationIcons[mode]
  const isUpload = mode === 'upload'
  const fileCount = rows.reduce((total, row) => total + (isUpload ? entries[row.id]?.uploads?.length || 0 : row.documents.length), 0)
  const completed = rows.filter(row => results[row.id]?.ok).length
  const attempted = Object.values(results).some(Boolean)
  const failed = Object.values(results).some(result => result?.ok === false)
  const invalid = rows.some(row => !results[row.id]?.ok && validation(row))

  const update = (id, change) => {
    setEntries(current => ({ ...current, [id]: { ...current[id], ...change } }))
    setResults(current => ({ ...current, [id]: undefined }))
    setConfirmed(false)
  }
  function validation(row) {
    const entry = entries[row.id]
    if (isUpload) return entry?.uploads?.length ? '' : 'Awaiting files'
    if (mode === 'create') return entry?.title?.trim() ? '' : 'Enter a title'
    return ''
  }
  const submit = async event => {
    event.preventDefault()
    if (!confirmed || inProgress.current || invalid || completed === rows.length) return
    inProgress.current = true
    setRunning(true)
    try {
      for (const row of rows) {
        if (results[row.id]?.ok) continue
        setResults(current => ({ ...current, [row.id]: { message: 'Processing…' } }))
        try {
          const entry = entries[row.id]
          const files = entry?.uploads?.map(upload => upload.file) || []
          await onBatch(mode, row, { ...entry, files }, (file, position, percent) => setResults(current => ({
            ...current, [row.id]: { message: file + ' (' + position + '/' + files.length + '): ' + Math.round(percent) + '%', percent },
          })))
          setResults(current => ({ ...current, [row.id]: { ok: true, message: 'Completed' } }))
        } catch (error) {
          setResults(current => ({ ...current, [row.id]: { ok: false, message: error.message || 'Failed' } }))
        }
      }
    } finally {
      try {
        if (mode !== 'download') await onBatchComplete()
      } finally {
        inProgress.current = false
        setRunning(false)
      }
    }
  }
  return <SyllabusDialog className="syllabus-modal syllabus-batch-dialog" aria-label={title} busy={running} onClose={onClose}>
    <header className="syllabus-modal__header">
      <span className="syllabus-modal__mark" aria-hidden="true"><Icon size={21} /></span>
      <div><h2>{title}</h2><p>{operationHelp[mode]}</p></div>
      <button type="button" className="syllabus-icon-button" disabled={running} aria-label="Close batch dialog" onClick={onClose}><X size={18} /></button>
    </header>
    <form className="syllabus-batch-form" onSubmit={submit}>
      <div className="syllabus-batch-body">
        <div className="syllabus-batch-summary">
          <strong>{countLabel(rows.length, 'subject')}{(isUpload || mode === 'download') && ' · ' + countLabel(fileCount, 'document')}</strong>
          {(running || completed > 0) && <span role="status">{completed} of {rows.length} completed</span>}
        </div>
        <ul className="syllabus-batch-list">{rows.map(row => {
          const entry = entries[row.id]
          const result = results[row.id]
          const pending = validation(row)
          const status = result?.ok ? 'success' : result?.ok === false ? 'error' : result ? 'working' : pending ? 'pending' : 'ready'
          const statusLabel = { success: 'Completed', error: 'Failed', working: result?.percent == null ? 'Processing…' : 'Uploading', pending, ready: 'Ready' }
          return <li key={row.id} className="syllabus-batch-subject">
            <div className="syllabus-batch-subject__header">
              <div className="syllabus-batch-subject__name"><span>{row.code}</span><strong>{row.name}</strong></div>
              <span className="syllabus-batch-status" data-status={status} role="status">{result?.ok && <CheckCircle2 size={14} aria-hidden="true" />}{statusLabel[status]}</span>
            </div>
            {mode === 'create' && <div>
              <label className="syllabus-field"><span>Syllabus title</span><input required maxLength={160} value={entry?.title || ''} disabled={running || result?.ok} onChange={event => update(row.id, { title: event.target.value })} /></label>
              <label className="syllabus-field"><span>Description</span><textarea maxLength={2000} value={entry?.description || ''} disabled={running || result?.ok} onChange={event => update(row.id, { description: event.target.value })} /></label>
            </div>}
            {isUpload && !result?.ok && <SyllabusFileDropzone files={entry?.uploads || []} inputLabel={'Document for ' + row.code}
              maxFileSize={SYLLABUS_MAX_FILE_SIZE} disabled={running} onChange={(uploads, errors) => update(row.id, { uploads, errors })} />}
            {isUpload && !result?.ok && entry?.errors?.length > 0 && <p className="syllabus-batch-error" role="alert">{entry.errors.join(' ')}</p>}
            {mode === 'download' && <ul className="syllabus-batch-documents">{row.documents.map((file, index) => {
              const size = file.fileSize ?? file.FileSize
              return <li key={file.documentId ?? file.DocumentId ?? index}><FileText size={16} aria-hidden="true" /><span>{file.fileName || file.FileName || file.name || 'Document'}</span>{size != null && <small>{formatFileSize(size)}</small>}</li>
            })}</ul>}
            {result?.percent != null && <div className="syllabus-batch-progress"><progress value={result.percent} max={100} aria-label={'Upload progress for ' + row.name} /><small>{result.message}</small></div>}
            {result?.ok === false && <p className="syllabus-batch-error" role="alert">{result.message}</p>}
          </li>
        })}</ul>
      </div>
      <footer className="syllabus-modal__footer syllabus-batch-footer">
        {completed !== rows.length && <label className="syllabus-batch-confirm"><input type="checkbox" checked={confirmed} disabled={running} onChange={event => setConfirmed(event.target.checked)} /><span>{isUpload ? 'I confirm each file is mapped to the correct subject.' : 'I confirm the listed subjects.'}</span></label>}
        <div className="syllabus-batch-buttons">
          <button type="button" className="syllabus-btn syllabus-btn--secondary" disabled={running} onClick={onClose}>{attempted ? 'Close' : 'Cancel'}</button>
          {completed !== rows.length && <button type="submit" className="syllabus-btn syllabus-btn--primary" disabled={!confirmed || running || invalid}><Icon size={16} />{running ? 'Processing…' : failed ? 'Retry failed subjects' : title}</button>}
        </div>
      </footer>
    </form>
  </SyllabusDialog>
}
