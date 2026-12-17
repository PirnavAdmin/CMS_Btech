import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { showError, showSuccess } from '../../utils/toast.js'
import './NumberSeriesSettings.css'

const contextLabel = (record, keys) =>
  keys.map(key => record?.[key]).find(val => val != null && String(val).trim()) || ''

const formatLoadError = (err, entityName) => (
  err?.status === 404
    ? `The ${entityName} API endpoint is not active on the running backend server yet. Restart the Backend server and refresh this page.`
    : err?.message || `Unable to load ${entityName}.`
)

/**
 * Shared layout & persistence wrapper for Global Settings policy pages,
 * matching the Attendance Policy & ID/Number Series design system.
 */
export default function PolicySettingsShell({
  title,
  subtitle,
  cardTitle,
  cardDescription,
  icon: Icon,
  defaults,
  normalize,
  loadPolicy,
  savePolicy,
  validate,
  saveLabel,
  entityName,
  renderFields,
}) {
  const { selectedCollegeId, selectedCollege, selectedAcademicYear } = useAcademic()
  const { canAction } = useScreenAccess()
  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const canEdit = canAction('/settings', 'edit') || canAction('/college-institution-management', 'edit')

  const [loading, setLoading] = useState(() => Boolean(collegeId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [values, setValues] = useState(() => ({ ...defaults }))
  const [savedValues, setSavedValues] = useState(() => ({ ...defaults }))
  const [updatedAt, setUpdatedAt] = useState(null)

  const collegeName = contextLabel(selectedCollege, ['name', 'collegeName', 'Name', 'CollegeName'])
  const yearName = contextLabel(selectedAcademicYear, ['name', 'academicYearName', 'yearName', 'Name'])

  useEffect(() => {
    if (!collegeId) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
    })
    loadPolicy(collegeId)
      .then(data => {
        if (!active) return
        const next = normalize(data)
        setValues(next)
        setSavedValues(next)
        setUpdatedAt(data?.updatedAt || null)
      })
      .catch(err => {
        if (active) setError(formatLoadError(err, entityName))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [collegeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(savedValues),
    [values, savedValues],
  )

  const handleSave = async (event) => {
    event.preventDefault()
    if (!collegeId || saving) return
    const validationError = typeof validate === 'function' ? validate(values) : ''
    if (validationError) {
      setError(validationError)
      showError(validationError)
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await savePolicy(values, collegeId)
      const next = normalize(saved ?? values)
      setValues(next)
      setSavedValues(next)
      setUpdatedAt(saved?.updatedAt || new Date().toISOString())
      showSuccess(`${entityName} saved successfully.`)
    } catch (err) {
      const message = formatLoadError(err, entityName)
      setError(message)
      showError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardLayout>
      <main className="configuration-workspace ns-workspace">
        <nav className="ns-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/settings">Global Settings</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{title}</span>
        </nav>

        <PageHeader
          title={title}
          subtitle={subtitle}
          secondaryActions={
            <Link className="erp-btn erp-btn--secondary" to="/settings">
              <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
            </Link>
          }
        />

        <p className="ns-context">
          Working context: <strong>{collegeName || 'No college selected'}</strong>
          {yearName ? <> · <strong>{yearName}</strong></> : null}
          {updatedAt ? <> · Last updated: <strong>{new Date(updatedAt).toLocaleString('en-IN')}</strong></> : null}
        </p>

        {!collegeId ? (
          <AsyncState status="empty" title="Select a working college" message={`Select a working college under Global Settings to manage ${entityName}.`} />
        ) : loading ? (
          <AsyncState status="loading" title={`Loading ${entityName}…`} />
        ) : error && !savedValues ? (
          <AsyncState status="error" message={error} onRetry={() => window.location.reload()} />
        ) : (
          <section className="ns-editor-card">
            <header className="ns-editor-title">
              <span className="ns-series-icon">{Icon && <Icon aria-hidden="true" />}</span>
              <div>
                <h2>{cardTitle}</h2>
                <p>{cardDescription || subtitle}</p>
              </div>
            </header>

            {!canEdit && (
              <div className="ns-unavailable-banner" role="status">
                <ShieldCheck aria-hidden="true" />
                <div>
                  <strong>Read-only access</strong>
                  <p>Your role has view access only. An administrator with Global Settings edit permission is required to save changes.</p>
                </div>
              </div>
            )}

            {error && (
              <div className="ns-unavailable-banner" role="alert">
                <ShieldCheck aria-hidden="true" />
                <div>
                  <strong>Policy Notice</strong>
                  <p>{error}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSave} noValidate>
              <fieldset className="ns-form-grid ns-form-editable" disabled={!canEdit || saving}>
                {renderFields({ values, setValues, disabled: !canEdit || saving })}
              </fieldset>

              <footer className="ns-editor-actions">
                <Link className="erp-btn erp-btn--secondary" to="/settings">Cancel</Link>
                <button
                  type="button"
                  className="erp-btn erp-btn--secondary"
                  disabled={!canEdit || saving}
                  onClick={() => { setValues({ ...defaults }); setError('') }}
                >
                  <RotateCcw size={15} aria-hidden="true" /> Reset Defaults
                </button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={!canEdit || saving || !isDirty}>
                  <Save size={15} aria-hidden="true" /> {saving ? 'Saving…' : saveLabel}
                </button>
              </footer>
            </form>
          </section>
        )}
      </main>
    </DashboardLayout>
  )
}
