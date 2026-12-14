import { useId, useRef, useState } from 'react'
import { Eye, FileText, FileSpreadsheet, Presentation, Image as ImageIcon, X, RotateCcw, Upload, Ban, CheckCircle2, CircleAlert } from 'lucide-react'
import { classifySyllabusFile, formatFileSize, SYLLABUS_ACCEPT, SYLLABUS_MAX_FILE_SIZE, syllabusPreviewType, validateSyllabusFile, fileIdentity } from './syllabusFiles.js'

const iconFor = type => type === 'Image' ? ImageIcon : type === 'Spreadsheet' ? FileSpreadsheet : type === 'Presentation' ? Presentation : FileText

const statusLabels = { queued: 'Ready to upload', uploaded: 'Uploaded', failed: 'Upload failed', cancelled: 'Cancelled' }

export default function SyllabusFileDropzone({ files, onChange, disabled = false, onRetry, onCancel, maxFileSize = SYLLABUS_MAX_FILE_SIZE, onPreview, editableTitles = false, inputLabel = 'Choose syllabus documents' }) {
  const inputRef = useRef(null)
  const helpId = useId()
  const [dragging, setDragging] = useState(false)
  const addFiles = incoming => {
    const next = [...files]
    const errors = []
    const existing = new Set(next.map(item => fileIdentity(item.file)))
    for (const file of incoming) {
      const error = validateSyllabusFile(file, maxFileSize)
      if (error) { errors.push(file.name + ': ' + error); continue }
      const identity = fileIdentity(file)
      if (existing.has(identity)) { errors.push(file.name + ': this file is already selected.'); continue }
      existing.add(identity)
      next.push({ key: identity + '|' + Math.random().toString(36).slice(2), file, title: file.name.replace(/\.[^.]+$/, ''), status: 'queued', progress: 0, message: '' })
    }
    onChange(next, errors)
  }
  const handleDrop = event => {
    event.preventDefault()
    setDragging(false)
    if (!disabled && event.dataTransfer.files.length) addFiles(Array.from(event.dataTransfer.files))
  }

  return <section className="syllabus-dropzone-section" aria-label="Syllabus documents">
    {editableTitles && <div className="syllabus-upload-documents-heading">
      <h3>Documents</h3>
      <span role="status">{files.length > 0 ? files.length + (files.length === 1 ? ' file selected' : ' files selected') : ''}</span>
    </div>}
    <div className="syllabus-dropzone" data-dragging={!disabled && dragging} data-disabled={disabled}
      onDragOver={event => {
        if (!Array.from(event.dataTransfer.types).includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
        if (!disabled) setDragging(true)
      }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
      onDrop={handleDrop}>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={SYLLABUS_ACCEPT}
        disabled={disabled}
        hidden={editableTitles}
        aria-label={inputLabel}
        aria-describedby={helpId}
        onChange={event => { addFiles(Array.from(event.target.files || [])); event.target.value = '' }}
      />
      <span className="syllabus-dropzone__icon" aria-hidden="true"><Upload size={20} /></span>
      {editableTitles ? <>
        <strong>Drag and drop documents</strong>
        <div id={helpId} className="syllabus-dropzone__help">
          <span>PDF, Office, OpenDocument, text, CSV and images</span>
          <span>Up to {formatFileSize(maxFileSize)} per file</span>
        </div>
        <button type="button" className="syllabus-btn syllabus-btn--secondary" disabled={disabled} aria-describedby={helpId} onClick={() => inputRef.current?.click()}>Browse files</button>
      </> : <>
        <strong>Drop documents here or Browse Files</strong>
        <span>PDF, Office, OpenDocument, text, CSV and image files</span>
        <small id={helpId}>Maximum {formatFileSize(maxFileSize)} per file. Multiple files are supported.</small>
      </>}
    </div>
    {files.length > 0 && <ul className="syllabus-file-list">
      {files.map(item => {
        const type = classifySyllabusFile(item.file)
        const Icon = iconFor(type)
        const previewable = syllabusPreviewType(item.file)
        const uploading = item.status === 'uploading'
        const progress = Math.round(item.progress || 0)
        const status = uploading ? 'Uploading ' + progress + '%' : statusLabels[item.status]
        return <li className="syllabus-file" key={item.key}>
          <span className="syllabus-file__icon" aria-hidden="true"><Icon size={19} /></span>
          <div className="syllabus-file__details">
            <strong title={item.file.name}>{item.file.name}</strong>
            <small>{item.file.name.split('.').pop()?.toUpperCase() || type} · {formatFileSize(item.file.size)}</small>
            <span className="syllabus-file__status" data-status={item.status} aria-live={uploading ? 'off' : 'polite'}>
              {item.status === 'uploaded' && <CheckCircle2 size={14} aria-hidden="true" />}
              {item.status === 'failed' && <CircleAlert size={14} aria-hidden="true" />}
              {editableTitles ? status : item.message || status}
            </span>
            {uploading && <progress max="100" value={progress} aria-label={'Upload progress for ' + item.file.name} />}
          </div>
          <span className="syllabus-file__actions">
            {previewable && onPreview && <button type="button" className="syllabus-icon-button" title="Preview" onClick={() => onPreview(item.file)} aria-label={'Preview ' + item.file.name}><Eye size={17} aria-hidden="true" /></button>}
            {uploading && onCancel && <button type="button" className="syllabus-icon-button" title="Cancel upload" aria-label={'Cancel ' + item.file.name + ' upload'} onClick={() => onCancel(item.key)}><Ban size={16} aria-hidden="true" /></button>}
            {(item.status === 'failed' || item.status === 'cancelled') && !disabled && onRetry && <button type="button" className="syllabus-icon-button" title="Retry upload" aria-label={'Retry ' + item.file.name} onClick={() => onRetry(item.key)}><RotateCcw size={16} aria-hidden="true" /></button>}
            {!uploading && !disabled && <button type="button" className="syllabus-icon-button" title="Remove file" aria-label={'Remove ' + item.file.name} onClick={() => onChange(files.filter(file => file.key !== item.key), [])}><X size={17} aria-hidden="true" /></button>}
          </span>
          {editableTitles && <label className="syllabus-field syllabus-file__title"><span>Document title</span>
            <input value={item.title} maxLength={160} disabled={disabled || item.status === 'uploaded'} onChange={event => onChange(files.map(file => file.key === item.key ? { ...file, title: event.target.value } : file), [])} />
          </label>}
          {editableTitles && item.status === 'failed' && item.message && <p className="syllabus-file__error">{item.message}</p>}
        </li>
      })}
    </ul>}
  </section>
}
