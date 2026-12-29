import { useEffect, useState } from 'react'
import { GraduationCap } from 'lucide-react'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import { useAcademic } from '../../context/AcademicContext.jsx'
import PolicySettingsShell from './PolicySettingsShell.jsx'

const DEFAULTS = {
  condonationMinPercent: 65,
  condonationFeeAmount: 500,
  maxBacklogsForPromotion: 4,
  minCreditsForPromotionPercent: 50,
  detentionMode: 'Both',
  allowProvisionalPromotion: false,
}

const normalize = (data) => ({
  condonationMinPercent: Number(data?.condonationMinPercent ?? DEFAULTS.condonationMinPercent),
  condonationFeeAmount: Number(data?.condonationFeeAmount ?? DEFAULTS.condonationFeeAmount),
  maxBacklogsForPromotion: Number(data?.maxBacklogsForPromotion ?? DEFAULTS.maxBacklogsForPromotion),
  minCreditsForPromotionPercent: Number(data?.minCreditsForPromotionPercent ?? DEFAULTS.minCreditsForPromotionPercent),
  detentionMode: String(data?.detentionMode || DEFAULTS.detentionMode),
  allowProvisionalPromotion: Boolean(data?.allowProvisionalPromotion ?? DEFAULTS.allowProvisionalPromotion),
})

const numOrBlank = (val) => (val === '' ? '' : Number(val))

const validatePromotionPolicy = (v) => {
  if (v.condonationMinPercent === '' || !Number.isFinite(Number(v.condonationMinPercent)) || v.condonationMinPercent < 0 || v.condonationMinPercent > 100) {
    return 'Condonation Minimum Attendance (%) must be between 0 and 100.'
  }
  if (v.condonationFeeAmount === '' || !Number.isFinite(Number(v.condonationFeeAmount)) || v.condonationFeeAmount < 0 || v.condonationFeeAmount > 50000) {
    return 'Condonation Fee Amount must be between ₹0 and ₹50,000.'
  }
  if (v.maxBacklogsForPromotion === '' || !Number.isFinite(Number(v.maxBacklogsForPromotion)) || v.maxBacklogsForPromotion < 0 || v.maxBacklogsForPromotion > 40) {
    return 'Max Active Backlogs for Year Promotion must be between 0 and 40.'
  }
  if (v.minCreditsForPromotionPercent === '' || !Number.isFinite(Number(v.minCreditsForPromotionPercent)) || v.minCreditsForPromotionPercent < 0 || v.minCreditsForPromotionPercent > 100) {
    return 'Minimum Credits Required for Promotion (%) must be between 0 and 100.'
  }
  return ''
}

export default function CollegePromotionPolicySettings() {
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const [minAttendanceLimit, setMinAttendanceLimit] = useState(75)

  useEffect(() => {
    if (!collegeId) return undefined
    let active = true
    globalSettingsApi.getAttendancePolicy(collegeId)
      .then(data => {
        if (active && Number.isFinite(Number(data?.minAttendancePercent))) {
          setMinAttendanceLimit(Number(data.minAttendancePercent))
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [collegeId])

  const validateWithAttendance = (v) => {
    const baseError = validatePromotionPolicy(v)
    if (baseError) return baseError
    if (Number(v.condonationMinPercent) >= minAttendanceLimit) {
      return `Condonation Minimum Attendance (%) must be below the institutional Attendance Eligibility (${minAttendanceLimit}%).`
    }
    return ''
  }

  return (
    <PolicySettingsShell
      title="Promotion, Detention & Condonation Policy"
      subtitle="Configure B.Tech credit promotion thresholds, backlog limits, and attendance condonation rules."
      cardTitle="Promotion & Detention Rules"
      cardDescription="Controls year-end student promotion eligibility, credit detention, and medical condonation thresholds."
      icon={GraduationCap}
      defaults={DEFAULTS}
      normalize={normalize}
      validate={validateWithAttendance}
      loadPolicy={globalSettingsApi.getPromotionPolicy}
      savePolicy={globalSettingsApi.savePromotionPolicy}
      saveLabel="Save Promotion Policy"
      entityName="Promotion & Detention Policy"
      renderFields={({ values, setValues }) => (
        <>
          <label htmlFor="promo-condonation-min">
            <span>Condonation Minimum Attendance (%) *</span>
            <input id="promo-condonation-min" type="number" min={0} max={100} value={values.condonationMinPercent}
              onChange={e => setValues(prev => ({ ...prev, condonationMinPercent: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Students between this % and eligibility % may apply for condonation approval.</small>
          </label>

          <label htmlFor="promo-condonation-fee">
            <span>Condonation Fee Amount (₹) *</span>
            <input id="promo-condonation-fee" type="number" min={0} max={50000} step="0.01" value={values.condonationFeeAmount}
              onChange={e => setValues(prev => ({ ...prev, condonationFeeAmount: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Standard fee collected when approving attendance condonation.</small>
          </label>

          <label htmlFor="promo-max-backlogs">
            <span>Max Active Backlogs for Year Promotion *</span>
            <input id="promo-max-backlogs" type="number" min={0} max={40} value={values.maxBacklogsForPromotion}
              onChange={e => setValues(prev => ({ ...prev, maxBacklogsForPromotion: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Maximum uncleared subjects allowed to promote to the next academic year.</small>
          </label>

          <label htmlFor="promo-min-credits">
            <span>Minimum Credits Required for Promotion (%) *</span>
            <input id="promo-min-credits" type="number" min={0} max={100} value={values.minCreditsForPromotionPercent}
              onChange={e => setValues(prev => ({ ...prev, minCreditsForPromotionPercent: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Minimum percentage of cumulative credits earned (e.g. 50% as per university norms).</small>
          </label>

          <label htmlFor="promo-detention-mode">
            <span>Detention Enforcement Mode *</span>
            <select id="promo-detention-mode" value={values.detentionMode}
              onChange={e => setValues(prev => ({ ...prev, detentionMode: e.target.value }))}>
              <option value="Both">Both Attendance &amp; Credits</option>
              <option value="Attendance">Attendance Shortage Only</option>
              <option value="Credits">Credit / Backlog Shortage Only</option>
            </select>
            <small className="ns-muted">Determines which criteria trigger automatic year-end detention.</small>
          </label>

          <label className="ns-checkbox-field" htmlFor="promo-provisional">
            <input id="promo-provisional" type="checkbox" checked={Boolean(values.allowProvisionalPromotion)}
              onChange={e => setValues(prev => ({ ...prev, allowProvisionalPromotion: e.target.checked }))} />
            <span>Allow provisional promotion pending supplementary results</span>
          </label>
        </>
      )}
    />
  )
}
