import { useEffect, useRef, useState } from 'react'
import { list, loadGradePolicy, saveGradePolicy } from '../../../services/scopedModulesService'
import { validateBands } from '../../../utils/gradeResultModel'
import './PublicationGrades.css'

const emptyBand = { grade: '', min: '', max: '', points: '', pass: '' }
const fields = [
  { key: 'grade', label: 'Grade' },
  { key: 'min', label: 'Minimum %', max: 100 },
  { key: 'max', label: 'Maximum %', max: 100 },
  { key: 'points', label: 'Grade points', max: 10 },
]

function toLegacyBand(rule) {
  const maxCents = Math.round(Number(rule.maxPercentage) * 100)
  return {
    grade: rule.gradeCode,
    min: rule.minPercentage,
    max: maxCents === 10000 ? 100 : (maxCents + 1) / 100,
    points: rule.gradePoint ?? '',
    pass: [true, 1, '1'].includes(rule.isPass) ? 'pass' : 'fail',
  }
}

export default function PublicationGrades({
  collegeId, academicYearId, canCreate, canEdit, onSaved, onSavingChange, onClose,
}) {
  const [policy, setPolicy] = useState(null)
  const [bands, setBands] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const nextKey = useRef(0)
  const inFlight = useRef(false)
  const canSave = policy ? canEdit : canCreate

  useEffect(() => {
    let current = true
    const scope = { collegeId, academicYearId }
    setLoading(true)
    setLoadFailed(false)
    setError('')
    async function load() {
      const saved = await loadGradePolicy(scope)
      const rows = saved
        ? (saved.bands ?? []).map(band => ({
          ...emptyBand, ...band, pass: band.pass === true ? 'pass' : band.pass === false ? 'fail' : '',
        }))
        : (await list('grades', { collegeId }).catch(() => []))
          .filter(rule => String(rule.collegeId) === String(collegeId) &&
            [true, 1, '1'].includes(rule.status) && rule.gradeCode &&
            rule.gradeCode.trim().toUpperCase() !== 'TEST_PASS')
          .map(toLegacyBand)
      if (!current) return
      setPolicy(saved)
      setBands((rows.length ? rows : [emptyBand])
        .sort((left, right) => Number(left.min) - Number(right.min))
        .map(band => ({ ...band, key: ++nextKey.current })))
    }
    load().catch(reason => {
      if (!current) return
      setLoadFailed(true)
      setError(reason.message || 'Unable to load the grade scale.')
    }).finally(() => {
      if (current) setLoading(false)
    })
    return () => { current = false }
  }, [collegeId, academicYearId, attempt])

  function update(key, field, value) {
    setBands(rows => rows.map(row => row.key === key ? { ...row, [field]: value } : row))
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    if (!canSave || inFlight.current) return
    const bandsError = validateBands(bands)
    if (bandsError || bands.some(band => !band.pass)) {
      setError(bandsError || 'Choose Pass or Fail for every grade band.')
      return
    }

    const approvedBands = bands.map(band => ({
      grade: band.grade.trim().toUpperCase(),
      min: Number(band.min),
      max: Number(band.max),
      points: Number(band.points),
      pass: band.pass === 'pass',
    }))
    inFlight.current = true
    setSaving(true)
    onSavingChange(true)
    let saved = false
    try {
      await saveGradePolicy({ collegeId: Number(collegeId), academicYearId: Number(academicYearId) }, approvedBands, policy)
      saved = true
    } catch (reason) {
      setError(reason.backendMessage || reason.message || 'Unable to save the grade scale.')
    } finally {
      inFlight.current = false
      setSaving(false)
      onSavingChange(false)
    }
    if (saved) onSaved()
  }

  if (loading) return <p role="status">Loading grade scale…</p>

  return <form className="publication-grades" onSubmit={save}>
    {error && <p className="marks-approval-error" role="alert">{error}</p>}
    {loadFailed ? <button type="button" className="erp-btn erp-btn--secondary"
      onClick={() => setAttempt(value => value + 1)}>Retry loading grades</button> : <>
      <p>Enter the approved grade bands for this academic year. Cover 0–100% with no gaps or overlaps.</p>
      <fieldset disabled={saving || !canSave}>
        <legend>Grade bands</legend>
        {bands.map((band, index) => <div key={band.key} className="publication-grades__row" role="group"
          aria-label={`Grade band ${index + 1}`}>
          {fields.map(({ key, label, max }) => <label key={key}>
            <span>{label}</span>
            <input required type={max ? 'number' : 'text'} value={band[key]}
              {...(max ? { min: 0, max, step: '0.01' } : { maxLength: 20 })}
              onChange={event => update(band.key, key, event.target.value)} />
          </label>)}
          <label><span>Result</span><select required value={band.pass}
            onChange={event => update(band.key, 'pass', event.target.value)}>
            <option value="">Select</option><option value="pass">Pass</option><option value="fail">Fail</option>
          </select></label>
          <button type="button" className="erp-btn erp-btn--secondary" aria-label={`Remove grade band ${index + 1}`}
            disabled={bands.length <= 1}
            onClick={() => { setBands(rows => rows.filter(row => row.key !== band.key)); setError('') }}>Remove</button>
        </div>)}
      </fieldset>
      {!canSave && <p role="status">Your account does not have permission to save this grade scale.</p>}
      <div className="publication-grades__actions">
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!canSave || saving || bands.length >= 100}
          onClick={() => {
            const key = ++nextKey.current
            setBands(rows => [...rows, { ...emptyBand, key }])
          }}>Add Grade</button>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={saving} onClick={onClose}>Cancel grade changes</button>
        <button type="submit" className="erp-btn erp-btn--primary" disabled={!canSave || saving}>
          {saving ? 'Saving…' : 'Save Grades'}
        </button>
      </div>
    </>}
  </form>
}
