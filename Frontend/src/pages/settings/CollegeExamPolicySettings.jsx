import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Award, RotateCcw, Save, ShieldCheck } from 'lucide-react'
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
  internalPassPercent: 40,
  externalPassPercent: 35,
  overallPassPercent: 40,
  gradingScale: '10-Point CGPA',
  maxGraceMarks: 5,
  allowSupplementaryWithBacklogs: true,
}

const contextLabel = (record, keys) => keys.map(key => record?.[key]).find(val => val != null && String(val).trim()) || ''

export default function CollegeExamPolicySettings() {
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
    setLoading(true)
    setError('')
    globalSettingsApi.getExamPolicy(collegeId)
      .then(data => {
        if (!active) return
        const next = {
          internalPassPercent: Number(data?.internalPassPercent ?? DEFAULTS.internalPassPercent),
          externalPassPercent: Number(data?.externalPassPercent ?? DEFAULTS.externalPassPercent),
          overallPassPercent: Number(data?.overallPassPercent ?? DEFAULTS.overallPassPercent),
          gradingScale: String(data?.gradingScale || DEFAULTS.gradingScale),
          maxGraceMarks: Number(data?.maxGraceMarks ?? DEFAULTS.maxGraceMarks),
          allowSupplementaryWithBacklogs: data?.allowSupplementaryWithBacklogs ?? DEFAULTS.allowSupplementaryWithBacklogs,
        }
        setValues(next)
        setSavedValues(next)
        setUpdatedAt(data?.updatedAt || null)
      })
      .catch(err => {
        if (active) setError(err?.message || 'Unable to load Examination & Grading Policy.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [collegeId])

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(savedValues),
    [values, savedValues],
  )

  const handleSave = async (event) => {
    event.preventDefault()
    if (!collegeId || saving) return
    setSaving(true)
    try {
      const saved = await globalSettingsApi.saveExamPolicy(values, collegeId)
      const next = {
        internalPassPercent: Number(saved?.internalPassPercent ?? values.internalPassPercent),
        externalPassPercent: Number(saved?.externalPassPercent ?? values.externalPassPercent),
        overallPassPercent: Number(saved?.overallPassPercent ?? values.overallPassPercent),
        gradingScale: String(saved?.gradingScale || values.gradingScale),
        maxGraceMarks: Number(saved?.maxGraceMarks ?? values.maxGraceMarks),
        allowSupplementaryWithBacklogs: saved?.allowSupplementaryWithBacklogs ?? values.allowSupplementaryWithBacklogs,
      }
      setValues(next)
      setSavedValues(next)
      setUpdatedAt(saved?.updatedAt || new Date().toISOString())
      showSuccess('Examination & Grading Policy saved successfully.')
    } catch (err) {
      showError(err?.message || 'Unable to save Examination & Grading Policy.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardLayout>
      <main className="global-settings-page">
        <PageHeader
          title="Examination & Grading Policy"
          subtitle="Configure institutional pass thresholds, grading scale, grace marks, and supplementary backlog rules."
          actions={
            <Link className="erp-btn erp-btn--secondary" to="/settings">
              <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
            </Link>
          }
        />

        {!collegeId ? (
          <AsyncState status="empty" title="Select a college" message="Choose a working college from Global Settings to manage its Examination Policy." />
        ) : loading ? (
          <AsyncState status="loading" title="Loading examination policy…" />
        ) : error ? (
          <AsyncState status="error" message={error} onRetry={() => window.location.reload()} />
        ) : (
          <form className="policy-card" onSubmit={handleSave}>
            <div className="policy-card__header">
              <div>
                <h2><Award size={18} aria-hidden="true" /> Exam &amp; Grading Rules</h2>
                <p>Context: <strong>{collegeName || `College ${collegeId}`}</strong>{yearName ? ` · ${yearName}` : ''}</p>
              </div>
              {updatedAt && <span className="policy-badge"><ShieldCheck size={14} aria-hidden="true" /> Last saved {new Date(updatedAt).toLocaleString()}</span>}
            </div>

            <div className="policy-grid">
              <label className="policy-field">
                <span>Internal Minimum Pass (%)</span>
                <input type="number" min={0} max={100} disabled={!canEdit || saving} value={values.internalPassPercent}
                  onChange={e => setValues(prev => ({ ...prev, internalPassPercent: Number(e.target.value) }))} />
                <small>Minimum mid-term / internal marks % required.</small>
              </label>

              <label className="policy-field">
                <span>External Minimum Pass (%)</span>
                <input type="number" min={0} max={100} disabled={!canEdit || saving} value={values.externalPassPercent}
                  onChange={e => setValues(prev => ({ ...prev, externalPassPercent: Number(e.target.value) }))} />
                <small>Minimum semester-end external exam % required.</small>
              </label>

              <label className="policy-field">
                <span>Overall Subject Pass (%)</span>
                <input type="number" min={1} max={100} disabled={!canEdit || saving} value={values.overallPassPercent}
                  onChange={e => setValues(prev => ({ ...prev, overallPassPercent: Number(e.target.value) }))} />
                <small>Combined internal + external minimum pass percentage.</small>
              </label>

              <label className="policy-field">
                <span>Grading Scale</span>
                <select disabled={!canEdit || saving} value={values.gradingScale}
                  onChange={e => setValues(prev => ({ ...prev, gradingScale: e.target.value }))}>
                  <option value="10-Point CGPA">10-Point CGPA</option>
                  <option value="Percentage">Percentage</option>
                  <option value="4-Point GPA">4-Point GPA</option>
                </select>
                <small>Institutional GPA / percentage scale for memos and transcripts.</small>
              </label>

              <label className="policy-field">
                <span>Maximum Grace Marks</span>
                <input type="number" min={0} max={25} disabled={!canEdit || saving} value={values.maxGraceMarks}
                  onChange={e => setValues(prev => ({ ...prev, maxGraceMarks: Number(e.target.value) }))} />
                <small>Maximum moderation / grace marks permitted per subject/semester.</small>
              </label>

              <label className="policy-field policy-field--checkbox">
                <input type="checkbox" disabled={!canEdit || saving} checked={Boolean(values.allowSupplementaryWithBacklogs)}
                  onChange={e => setValues(prev => ({ ...prev, allowSupplementaryWithBacklogs: e.target.checked }))} />
                <span>Allow supplementary exam registration for active backlogs</span>
              </label>
            </div>

            {canEdit && (
              <div className="policy-card__actions">
                <button type="button" className="erp-btn erp-btn--secondary" disabled={!isDirty || saving}
                  onClick={() => setValues({ ...savedValues })}>
                  <RotateCcw size={15} aria-hidden="true" /> Reset
                </button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={!isDirty || saving}>
                  <Save size={15} aria-hidden="true" /> {saving ? 'Saving…' : 'Save Exam Policy'}
                </button>
              </div>
            )}
          </form>
        )}
      </main>
    </DashboardLayout>
  )
}
