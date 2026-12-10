import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Receipt, RotateCcw, Save, ShieldCheck } from 'lucide-react'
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
  lateFeeGraceDays: 7,
  lateFeePerDay: 50,
  allowPartialPayment: true,
  receiptFooterNote: 'System-generated receipt. Valid without physical signature.',
}

const contextLabel = (record, keys) => keys.map(key => record?.[key]).find(val => val != null && String(val).trim()) || ''

export default function CollegeFeePolicySettings() {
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
    globalSettingsApi.getFeePolicy(collegeId)
      .then(data => {
        if (!active) return
        const next = {
          lateFeeGraceDays: Number(data?.lateFeeGraceDays ?? DEFAULTS.lateFeeGraceDays),
          lateFeePerDay: Number(data?.lateFeePerDay ?? DEFAULTS.lateFeePerDay),
          allowPartialPayment: data?.allowPartialPayment ?? DEFAULTS.allowPartialPayment,
          receiptFooterNote: String(data?.receiptFooterNote ?? DEFAULTS.receiptFooterNote),
        }
        setValues(next)
        setSavedValues(next)
        setUpdatedAt(data?.updatedAt || null)
      })
      .catch(err => {
        if (active) setError(err?.message || 'Unable to load Fee & Receipt Policy.')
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
      const saved = await globalSettingsApi.saveFeePolicy(values, collegeId)
      const next = {
        lateFeeGraceDays: Number(saved?.lateFeeGraceDays ?? values.lateFeeGraceDays),
        lateFeePerDay: Number(saved?.lateFeePerDay ?? values.lateFeePerDay),
        allowPartialPayment: saved?.allowPartialPayment ?? values.allowPartialPayment,
        receiptFooterNote: String(saved?.receiptFooterNote ?? values.receiptFooterNote),
      }
      setValues(next)
      setSavedValues(next)
      setUpdatedAt(saved?.updatedAt || new Date().toISOString())
      showSuccess('Fee & Receipt Policy saved successfully.')
    } catch (err) {
      showError(err?.message || 'Unable to save Fee & Receipt Policy.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardLayout>
      <main className="global-settings-page">
        <PageHeader
          title="Fee & Receipt Policy"
          subtitle="Configure late-fee grace periods, daily penalty charges, partial payments, and receipt footer text."
          actions={
            <Link className="erp-btn erp-btn--secondary" to="/settings">
              <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
            </Link>
          }
        />

        {!collegeId ? (
          <AsyncState status="empty" title="Select a college" message="Choose a working college from Global Settings to manage its Fee Policy." />
        ) : loading ? (
          <AsyncState status="loading" title="Loading fee policy…" />
        ) : error ? (
          <AsyncState status="error" message={error} onRetry={() => window.location.reload()} />
        ) : (
          <form className="policy-card" onSubmit={handleSave}>
            <div className="policy-card__header">
              <div>
                <h2><Receipt size={18} aria-hidden="true" /> Fee &amp; Receipt Rules</h2>
                <p>Context: <strong>{collegeName || `College ${collegeId}`}</strong>{yearName ? ` · ${yearName}` : ''}</p>
              </div>
              {updatedAt && <span className="policy-badge"><ShieldCheck size={14} aria-hidden="true" /> Last saved {new Date(updatedAt).toLocaleString()}</span>}
            </div>

            <div className="policy-grid">
              <label className="policy-field">
                <span>Late Fee Grace Period (Days)</span>
                <input type="number" min={0} max={90} disabled={!canEdit || saving} value={values.lateFeeGraceDays}
                  onChange={e => setValues(prev => ({ ...prev, lateFeeGraceDays: Number(e.target.value) }))} />
                <small>Days after due date before late-fee penalty applies.</small>
              </label>

              <label className="policy-field">
                <span>Late Fee Charge Per Day (₹)</span>
                <input type="number" min={0} max={10000} step="0.01" disabled={!canEdit || saving} value={values.lateFeePerDay}
                  onChange={e => setValues(prev => ({ ...prev, lateFeePerDay: Number(e.target.value) }))} />
                <small>Daily overdue penalty amount charged after grace days.</small>
              </label>

              <label className="policy-field policy-field--checkbox">
                <input type="checkbox" disabled={!canEdit || saving} checked={Boolean(values.allowPartialPayment)}
                  onChange={e => setValues(prev => ({ ...prev, allowPartialPayment: e.target.checked }))} />
                <span>Allow partial / installment fee payments</span>
              </label>

              <label className="policy-field" style={{ gridColumn: '1 / -1' }}>
                <span>Official Receipt Footer Note</span>
                <input type="text" maxLength={300} disabled={!canEdit || saving} value={values.receiptFooterNote}
                  onChange={e => setValues(prev => ({ ...prev, receiptFooterNote: e.target.value }))} />
                <small>Printed at the bottom of generated student fee receipts (max 300 characters).</small>
              </label>
            </div>

            {canEdit && (
              <div className="policy-card__actions">
                <button type="button" className="erp-btn erp-btn--secondary" disabled={!isDirty || saving}
                  onClick={() => setValues({ ...savedValues })}>
                  <RotateCcw size={15} aria-hidden="true" /> Reset
                </button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={!isDirty || saving}>
                  <Save size={15} aria-hidden="true" /> {saving ? 'Saving…' : 'Save Fee Policy'}
                </button>
              </div>
            )}
          </form>
        )}
      </main>
    </DashboardLayout>
  )
}
