import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RotateCcw, Save, ShieldCheck, UserCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import { showError, showSuccess } from '../../utils/toast.js'
import './NumberSeriesSettings.css'

const DEFAULTS = {
  minAttendancePercent: 75,
  condonationAttendancePercent: 65,
  attendanceEditWindowHours: 48,
}

const FIELDS = [
  {
    key: 'minAttendancePercent',
    label: 'Minimum Attendance Required (%)',
    min: 40,
    max: 99,
    hint: 'Students below this % appear in Student Attendance Shortage List & below-threshold reports.',
  },
  {
    key: 'condonationAttendancePercent',
    label: 'Critical / Condonation Attendance Threshold (%)',
    min: 0,
    max: 99,
    hint: 'Students below this % are marked Critical in Student Attendance (must be ≤ Minimum Attendance %).',
  },
  {
    key: 'attendanceEditWindowHours',
    label: 'Attendance Edit / Lock Window (Hours)',
    min: 1,
    max: 720,
    hint: 'Hours allowed after a session for faculty attendance updates before lock.',
  },
]

const contextLabel = (record, keys) => keys.map(key => record?.[key]).find(val => val != null && String(val).trim()) || ''

const formatLoadError = (err) => (
  err?.status === 404
    ? 'Global settings API endpoint is not active on the running backend server. Rebuild and restart the Backend API server, then refresh this page.'
    : err?.message || 'Unable to load Attendance Policy.'
)

export default function CollegePolicySettings() {
  const { selectedCollegeId, selectedCollege, selectedAcademicYear } = useAcademic()
  const { canAction } = useScreenAccess()
  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const canEdit = canAction('/settings', 'edit') || canAction('/college-institution-management', 'edit')

  const [loading, setLoading] = useState(() => Boolean(collegeId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [values, setValues] = useState(() => ({ ...DEFAULTS }))
  const [savedValues, setSavedValues] = useState(() => ({ ...DEFAULTS }))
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
    globalSettingsApi.getAttendancePolicy(collegeId)
      .then(data => {
        if (!active) return
        const next = {
          minAttendancePercent: Number(data?.minAttendancePercent ?? DEFAULTS.minAttendancePercent),
          condonationAttendancePercent: Number(data?.condonationAttendancePercent ?? DEFAULTS.condonationAttendancePercent),
          attendanceEditWindowHours: Number(data?.attendanceEditWindowHours ?? DEFAULTS.attendanceEditWindowHours),
        }
        setValues(next)
        setSavedValues(next)
        setUpdatedAt(data?.updatedAt || null)
      })
      .catch(err => {
        if (active) setError(formatLoadError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [collegeId])

  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(savedValues), [values, savedValues])

  const validate = () => {
    const minAtt = Number(values.minAttendancePercent)
    const condAtt = Number(values.condonationAttendancePercent)
    const editHours = Number(values.attendanceEditWindowHours)
    if (!Number.isFinite(minAtt) || minAtt < 40 || minAtt > 99) return 'Minimum attendance % must be between 40 and 99.'
    if (!Number.isFinite(condAtt) || condAtt < 0 || condAtt > minAtt) return 'Critical / condonation % must be between 0 and Minimum attendance %.'
    if (!Number.isFinite(editHours) || editHours < 1 || editHours > 720) return 'Attendance edit window must be between 1 and 720 hours.'
    return ''
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (!canEdit || saving || !collegeId) return
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      showError(validationError)
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        minAttendancePercent: Number(values.minAttendancePercent),
        condonationAttendancePercent: Number(values.condonationAttendancePercent),
        attendanceEditWindowHours: Number(values.attendanceEditWindowHours),
      }
      const updated = await globalSettingsApi.saveAttendancePolicy(payload, collegeId)
      const persisted = {
        minAttendancePercent: Number(updated?.minAttendancePercent ?? payload.minAttendancePercent),
        condonationAttendancePercent: Number(updated?.condonationAttendancePercent ?? payload.condonationAttendancePercent),
        attendanceEditWindowHours: Number(updated?.attendanceEditWindowHours ?? payload.attendanceEditWindowHours),
      }
      setValues(persisted)
      setSavedValues(persisted)
      setUpdatedAt(updated?.updatedAt || new Date().toISOString())
      showSuccess('Attendance Policy saved.')
    } catch (err) {
      const message = formatLoadError(err)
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
          <span aria-current="page">Attendance Policy</span>
        </nav>

        <PageHeader
          title="Attendance Policy"
          subtitle="Configure institution-wide attendance eligibility thresholds used across Student Attendance & Shortage Monitoring."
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
          <AsyncState status="empty" title="Select a working college" message="Select a working college under Global Settings to manage Attendance Policy." />
        ) : loading ? (
          <AsyncState status="loading" title="Loading Attendance Policy…" />
        ) : (
          <section className="ns-editor-card">
            <header className="ns-editor-title">
              <span className="ns-series-icon"><UserCheck aria-hidden="true" /></span>
              <div>
                <h2>College Attendance Thresholds</h2>
                <p>Applied directly in Student Attendance shortage calculations and eligibility status badges.</p>
              </div>
            </header>

            {!canEdit && (
              <div className="ns-unavailable-banner" role="status">
                <ShieldCheck aria-hidden="true" />
                <div>
                  <strong>Read-only access</strong>
                  <p>Your role has view access only. An administrator with Global Settings edit permission is required to save policy changes.</p>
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

            <form onSubmit={handleSave}>
              <fieldset className="ns-form-grid ns-form-editable" disabled={!canEdit || saving}>
                {FIELDS.map(field => {
                  const id = `attendance-policy-${field.key}`
                  return (
                    <label key={field.key} htmlFor={id}>
                      <span>{field.label} *</span>
                      <input
                        id={id}
                        type="number"
                        min={field.min}
                        max={field.max}
                        value={values[field.key] ?? ''}
                        onChange={e => setValues(prev => ({
                          ...prev,
                          [field.key]: e.target.value === '' ? '' : Number(e.target.value),
                        }))}
                      />
                      <small className="ns-muted">{field.hint}</small>
                    </label>
                  )
                })}
              </fieldset>

              <footer className="ns-editor-actions">
                <Link className="erp-btn erp-btn--secondary" to="/settings">Cancel</Link>
                <button type="button" className="erp-btn erp-btn--secondary" onClick={() => { setValues({ ...DEFAULTS }); setError('') }} disabled={!canEdit || saving}>
                  <RotateCcw aria-hidden="true" /> Reset Defaults
                </button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={!canEdit || saving || !dirty}>
                  <Save aria-hidden="true" /> {saving ? 'Saving…' : 'Save Policy'}
                </button>
              </footer>
            </form>
          </section>
        )}
      </main>
    </DashboardLayout>
  )
}
