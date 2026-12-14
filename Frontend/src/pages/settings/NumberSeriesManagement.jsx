import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, BriefcaseBusiness, DoorOpen, FileText, GraduationCap, Hash, Presentation, ReceiptText, RotateCcw, Save, Search, Users } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import { showError, showSuccess } from '../../utils/toast.js'
import './NumberSeriesSettings.css'

const SERIES_META = [
  { id: 'student-admission', name: 'Student Admission Number', category: 'Students', icon: GraduationCap, description: 'Automatic admission/registration numbers assigned to newly admitted students.' },
  { id: 'teaching-staff', name: 'Teaching Staff ID', category: 'Staff', icon: Presentation, description: 'Employee IDs assigned to faculty and academic teaching staff.' },
  { id: 'non-teaching-staff', name: 'Non-Teaching Staff ID', category: 'Staff', icon: BriefcaseBusiness, description: 'Employee IDs assigned to administrative, technical, and support staff.' },
  { id: 'examination-code', name: 'Examination Code', category: 'Examinations', icon: BookOpen, description: 'Unique examination batch codes generated for exam timetables and hall tickets.' },
  { id: 'receipt-number', name: 'Receipt Number', category: 'Finance', icon: ReceiptText, description: 'Official receipt serial numbers generated for student fee payments.' },
  { id: 'room-id', name: 'Rooms & Classrooms ID', category: 'Facilities', icon: DoorOpen, description: 'Configurable ID format for rooms and classrooms.' },
  { id: 'section-id', name: 'Section ID', category: 'Academics', icon: Users, description: 'Configurable ID format for academic sections.' },
]

const ICON_MAP = Object.fromEntries(SERIES_META.map(item => [item.id, item]))
const FORMAT_TOKENS = ['{PREFIX}', '{YYYY}', '{YY}', '{SEQ}']

const contextName = (record, keys) => keys.map(key => record?.[key]).find(value => value != null && String(value).trim()) || ''

const formatSeriesError = (err, fallback) => (
  err?.status === 404
    ? 'Number-series API endpoint is not active on the running backend server. Rebuild and restart the Backend API server, then refresh.'
    : err?.message || fallback
)

function formatSeriesPreview(prefix = '', pattern = '{PREFIX}-{YYYY}-{SEQ}', length = 4, nextNumber = 1) {
  const now = new Date()
  const yyyy = String(now.getFullYear())
  const yy = yyyy.slice(-2)
  const digits = Math.min(10, Math.max(2, Number(length) || 4))
  const seqNum = Math.max(1, Number(nextNumber) || 1)
  const padded = String(seqNum).padStart(digits, '0')
  let result = String(pattern || '{PREFIX}-{YYYY}-{SEQ}')
    .replace(/\{PREFIX\}/gi, String(prefix || '').trim().toUpperCase())
    .replace(/\{YYYY\}/gi, yyyy)
    .replace(/\{YY\}/gi, yy)
    .replace(/\{SEQ\}/gi, padded)
  if (!result.includes(padded)) {
    result = result ? `${result}-${padded}` : padded
  }
  return result
}

function SettingsBreadcrumbs({ current }) {
  return <nav className="ns-breadcrumbs" aria-label="Breadcrumb">
    <Link to="/settings">Global Settings</Link><span aria-hidden="true">/</span>
    {current === 'ID & Number Series' ? <span aria-current="page">{current}</span> : <><Link to="/settings/number-series">ID &amp; Number Series</Link><span aria-hidden="true">/</span><span aria-current="page">{current}</span></>}
  </nav>
}

function WorkingContext() {
  const { selectedCollege, selectedAcademicYear } = useAcademic()
  const college = contextName(selectedCollege, ['name', 'collegeName', 'Name', 'CollegeName'])
  const year = contextName(selectedAcademicYear, ['name', 'academicYearName', 'yearName', 'Name', 'AcademicYearName'])
  return <p className="ns-context">Working context: <strong>{college || 'No college selected'}</strong>{year ? <> · <strong>{year}</strong></> : null}</p>
}

function SeriesDetails({ series, onClose }) {
  if (!series) return null
  const preview = series.samplePreview || formatSeriesPreview(series.prefix, series.formatPattern, series.numberLength, series.nextNumber)
  return <div className="ns-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="ns-details-dialog" role="dialog" aria-modal="true" aria-labelledby="ns-details-title">
      <header><div><small>{series.category}</small><h2 id="ns-details-title">{series.name}</h2></div><button type="button" className="ns-icon-button" aria-label="Close details" onClick={onClose}>×</button></header>
      <p>{series.description}</p>
      <dl>
        <div><dt>Status</dt><dd>{series.status || 'Active'}</dd></div>
        <div><dt>Prefix</dt><dd>{series.prefix || '-'}</dd></div>
        <div><dt>Format pattern</dt><dd>{series.formatPattern || '{PREFIX}-{YYYY}-{SEQ}'}</dd></div>
        <div><dt>Sequence digits</dt><dd>{series.numberLength || 4}</dd></div>
        <div><dt>Next sequence #</dt><dd>{series.nextNumber ?? series.startNumber ?? 1}</dd></div>
        <div><dt>Next formatted ID</dt><dd>{preview}</dd></div>
        <div><dt>Reset on Academic Year</dt><dd>{series.resetOnAcademicYear ? 'Yes' : 'No'}</dd></div>
      </dl>
      <footer><button type="button" className="erp-btn erp-btn--secondary" onClick={onClose}>Close</button></footer>
    </section>
  </div>
}

export function NumberSeriesManagement() {
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [details, setDetails] = useState(null)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(() => Boolean(collegeId))
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!collegeId) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
    })
    globalSettingsApi.listNumberSeries(collegeId)
      .then(data => {
        if (!active) return
        setRows(Array.isArray(data) ? data : [])
      })
      .catch(err => {
        if (!active) return
        setError(formatSeriesError(err, 'Unable to load college number series.'))
        setRows([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [collegeId])

  const seriesList = useMemo(() => {
    return rows.map(row => {
      const meta = ICON_MAP[row.id] || { icon: FileText }
      return {
        ...row,
        icon: meta.icon || FileText,
        samplePreview: row.samplePreview || formatSeriesPreview(row.prefix, row.formatPattern, row.numberLength, row.nextNumber),
      }
    })
  }, [rows])

  const categories = useMemo(() => [...new Set(seriesList.map(series => series.category).filter(Boolean))], [seriesList])

  const filtered = useMemo(() => seriesList.filter(series => {
    const matchesQuery = `${series.name} ${series.prefix} ${series.description}`.toLowerCase().includes(query.trim().toLowerCase())
    const matchesCategory = category === 'all' || series.category === category
    const matchesStatus = status === 'all' || String(series.status || '').toLowerCase() === status.toLowerCase()
    return matchesQuery && matchesCategory && matchesStatus
  }), [seriesList, query, category, status])

  return <DashboardLayout><main className="configuration-workspace ns-workspace">
    <SettingsBreadcrumbs current="ID & Number Series" />
    <PageHeader
      title="ID & Number Series"
      subtitle="Configure ID formats and sequences for institutional records."
      secondaryActions={
        <Link className="erp-btn erp-btn--secondary" to="/settings">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
        </Link>
      }
    />
    <WorkingContext />
    {!collegeId ? (
      <AsyncState status="empty" title="No college selected" message="Select a working college under Global Settings to manage ID & Number Series." />
    ) : loading ? (
      <AsyncState status="loading" title="Loading institutional number series…" />
    ) : error ? (
      <AsyncState status="error" message={error} />
    ) : (
      <section className="ns-directory" aria-label="Number series directory">
        <div className="ns-toolbar">
          <label className="ns-search"><Search aria-hidden="true" /><span className="sr-only">Search by series name</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search series or prefix" /></label>
          <label>Category<select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
          <label>Status<select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="Active">Active</option><option value="Inactive">Inactive</option></select></label>
        </div>
        {filtered.length ? <div className="ns-series-grid">{filtered.map(series => {
          const Icon = series.icon
          const activeStatus = String(series.status || 'Active').toLowerCase() === 'active'
          return <article className="ns-series-card" key={series.id}>
            <header>
              <span className="ns-series-icon"><Icon aria-hidden="true" /></span>
              <span className={`ns-status ${activeStatus ? 'ns-status-active' : 'ns-status-inactive'}`}>{series.status || 'Active'}</span>
            </header>
            <h2>{series.name}</h2>
            <div className="ns-preview"><small>Next formatted ID</small><strong>{series.samplePreview}</strong></div>
            <p>{series.description}</p>
            <footer>
              <button type="button" className="erp-btn erp-btn--primary" onClick={() => navigate(`/settings/number-series/${series.id}/edit`)}>Edit <ArrowRight aria-hidden="true" /></button>
              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setDetails(series)}>Details</button>
            </footer>
          </article>
        })}</div> : <div className="ns-empty" role="status"><h2>No matching number series</h2><p>Try a different search, category, or status filter.</p><button className="erp-btn erp-btn--secondary" type="button" onClick={() => { setQuery(''); setCategory('all'); setStatus('all') }}>Clear filters</button></div>}
      </section>
    )}
    <SeriesDetails series={details} onClose={() => setDetails(null)} />
  </main></DashboardLayout>
}

export function NumberSeriesEdit() {
  const { seriesId } = useParams()
  const meta = ICON_MAP[seriesId]
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const { canAction } = useScreenAccess()
  const navigate = useNavigate()

  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const canEdit = canAction('/settings', 'edit') || canAction('/college-institution-management', 'edit')

  const [loading, setLoading] = useState(() => Boolean(collegeId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedRecord, setSavedRecord] = useState(null)
  const [form, setForm] = useState({
    status: 'Active',
    prefix: '',
    formatPattern: '{PREFIX}-{YYYY}-{SEQ}',
    numberLength: 4,
    startNumber: 1,
    resetOnAcademicYear: true,
    description: meta?.description || '',
  })

  useEffect(() => {
    if (!meta || !collegeId) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
    })
    globalSettingsApi.getNumberSeries(seriesId, collegeId)
      .then(record => {
        if (!active || !record) return
        setSavedRecord(record)
        setForm({
          status: record.status || 'Active',
          prefix: record.prefix || '',
          formatPattern: record.formatPattern || '{PREFIX}-{YYYY}-{SEQ}',
          numberLength: Number(record.numberLength || 4),
          startNumber: Number(record.startNumber || 1),
          resetOnAcademicYear: Boolean(record.resetOnAcademicYear),
          description: record.description || meta.description || '',
        })
      })
      .catch(err => {
        if (active) setError(formatSeriesError(err, 'Unable to load this number series.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [seriesId, collegeId, meta])

  if (!meta) return <Navigate to="/settings/number-series" replace />
  const Icon = meta.icon

  const nextSequence = Math.max(Number(form.startNumber) || 1, Number(savedRecord?.nextNumber || 1))
  const livePreview = formatSeriesPreview(form.prefix, form.formatPattern, form.numberLength, nextSequence)

  const handleSave = async (event) => {
    event.preventDefault()
    if (!canEdit || saving || !collegeId) return

    const prefix = String(form.prefix || '').trim().toUpperCase()
    if (!prefix || !/^[A-Z0-9_-]{1,20}$/.test(prefix)) {
      const msg = 'Prefix is required and may contain only letters, digits, hyphens, or underscores (max 20 chars).'
      setError(msg)
      showError(msg)
      return
    }
    const pattern = String(form.formatPattern || '').trim().toUpperCase()
    if (!pattern.includes('{SEQ}')) {
      const msg = 'Format pattern must include the {SEQ} sequence placeholder.'
      setError(msg)
      showError(msg)
      return
    }
    const numberLength = Number(form.numberLength)
    const startNumber = Number(form.startNumber)
    if (!Number.isFinite(numberLength) || numberLength < 2 || numberLength > 10) {
      const msg = 'Number length must be between 2 and 10 digits.'
      setError(msg)
      showError(msg)
      return
    }
    if (!Number.isFinite(startNumber) || startNumber < 1) {
      const msg = 'Start number must be 1 or greater.'
      setError(msg)
      showError(msg)
      return
    }

    setSaving(true)
    setError('')
    try {
      const updated = await globalSettingsApi.saveNumberSeries(seriesId, {
        status: form.status,
        prefix,
        formatPattern: pattern,
        numberLength,
        startNumber,
        resetOnAcademicYear: Boolean(form.resetOnAcademicYear),
        description: String(form.description || '').trim(),
      }, collegeId)
      setSavedRecord(updated)
      showSuccess(`${meta.name} format saved.`)
      navigate('/settings/number-series')
    } catch (err) {
      const msg = err?.message || 'Failed to save number series configuration.'
      setError(msg)
      showError(msg)
    } finally {
      setSaving(false)
    }
  }

  const resetChanges = () => {
    if (!savedRecord) return
    setError('')
    setForm({
      status: savedRecord.status || 'Active',
      prefix: savedRecord.prefix || '',
      formatPattern: savedRecord.formatPattern || '{PREFIX}-{YYYY}-{SEQ}',
      numberLength: Number(savedRecord.numberLength || 4),
      startNumber: Number(savedRecord.startNumber || 1),
      resetOnAcademicYear: Boolean(savedRecord.resetOnAcademicYear),
      description: savedRecord.description || meta.description || '',
    })
  }

  const appendToken = (token) => {
    setForm(prev => {
      const cur = String(prev.formatPattern || '').trim()
      if (cur.toUpperCase().includes(token)) return prev
      return { ...prev, formatPattern: cur ? `${cur}-${token}` : token }
    })
  }

  return <DashboardLayout><main className="configuration-workspace ns-workspace">
    <SettingsBreadcrumbs current={`Edit ${meta.name}`} />
    <PageHeader title={`Configure ${meta.name}`} subtitle="Manage prefix, format tokens, zero-padded sequence length, and starting number." />
    <WorkingContext />
    {!collegeId ? (
      <AsyncState status="empty" title="No college selected" message="Select a working college under Global Settings before editing a number series." />
    ) : loading ? (
      <AsyncState status="loading" title={`Loading ${meta.name}…`} />
    ) : (
      <section className="ns-editor-card">
        <header className="ns-editor-title">
          <span className="ns-series-icon"><Icon aria-hidden="true" /></span>
          <div>
            <h2>Configuration Form</h2>
            <p>Format changes apply to upcoming auto-generated records for the selected college.</p>
          </div>
        </header>

        {!canEdit && (
          <div className="ns-unavailable-banner" role="status">
            <Hash aria-hidden="true" />
            <div><strong>Read-only permission</strong><p>Your account can view number series settings, but edit permission is required to save changes.</p></div>
          </div>
        )}

        {error && (
          <div className="ns-unavailable-banner" role="alert">
            <Hash aria-hidden="true" />
            <div><strong>Validation / Save Notice</strong><p>{error}</p></div>
          </div>
        )}

        <form onSubmit={handleSave}>
          <fieldset className="ns-form-grid ns-form-editable" disabled={!canEdit || saving}>
            <label>Series Name<span><input value={meta.name} readOnly disabled /></span></label>
            <label>Series Status<span>
              <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </span></label>
            <label>Prefix<span>
              <input
                value={form.prefix}
                maxLength={20}
                placeholder="e.g. ADM"
                onChange={e => setForm(p => ({ ...p, prefix: e.target.value.toUpperCase() }))}
              />
            </span></label>
            <label>Format Pattern<span>
              <input
                value={form.formatPattern}
                maxLength={60}
                placeholder="{PREFIX}-{YYYY}-{SEQ}"
                onChange={e => setForm(p => ({ ...p, formatPattern: e.target.value.toUpperCase() }))}
              />
              <div className="ns-token-row">
                {FORMAT_TOKENS.map(token => (
                  <button key={token} type="button" className="ns-token-btn" onClick={() => appendToken(token)}>+{token}</button>
                ))}
              </div>
            </span></label>
            <label>Number Length (Digits)<span>
              <select value={form.numberLength} onChange={e => setForm(p => ({ ...p, numberLength: Number(e.target.value) }))}>
                {[3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n} digits</option>)}
              </select>
            </span></label>
            <label>Start Number<span>
              <input
                type="number"
                min={1}
                max={9999999}
                value={form.startNumber}
                onChange={e => setForm(p => ({ ...p, startNumber: e.target.value === '' ? '' : Number(e.target.value) }))}
              />
            </span></label>
            <label className="ns-checkbox-field ns-form-wide">
              <input
                type="checkbox"
                checked={Boolean(form.resetOnAcademicYear)}
                onChange={e => setForm(p => ({ ...p, resetOnAcademicYear: e.target.checked }))}
              />
              <span>Reset sequence counter automatically at the start of each Academic Year</span>
            </label>
            <label className="ns-form-wide">Description<span>
              <textarea
                maxLength={300}
                value={form.description}
                onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
              />
            </span></label>
          </fieldset>

          <section className="ns-live-preview" aria-label="Live preview">
            <small>Live Preview (next generated ID · current sequence #{nextSequence})</small>
            <strong>{livePreview}</strong>
          </section>

          <footer className="ns-editor-actions">
            <Link className="erp-btn erp-btn--secondary" to="/settings/number-series">Cancel</Link>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={resetChanges} disabled={!canEdit || saving}>
              <RotateCcw aria-hidden="true" /> Reset Changes
            </button>
            <button type="submit" className="erp-btn erp-btn--primary" disabled={!canEdit || saving}>
              <Save aria-hidden="true" /> {saving ? 'Saving…' : 'Save Configuration'}
            </button>
          </footer>
        </form>
      </section>
    )}
    <Link className="erp-btn erp-btn--secondary ns-back-link" to="/settings/number-series"><ArrowLeft aria-hidden="true" /> Back to Number Series</Link>
  </main></DashboardLayout>
}
