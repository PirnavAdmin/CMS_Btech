import { Award } from 'lucide-react'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import PolicySettingsShell from './PolicySettingsShell.jsx'

const DEFAULTS = {
  internalPassPercent: 40,
  externalPassPercent: 35,
  overallPassPercent: 40,
  gradingScale: '10-Point CGPA',
  maxGraceMarks: 5,
  allowSupplementaryWithBacklogs: true,
}

const normalize = (data) => ({
  internalPassPercent: Number(data?.internalPassPercent ?? DEFAULTS.internalPassPercent),
  externalPassPercent: Number(data?.externalPassPercent ?? DEFAULTS.externalPassPercent),
  overallPassPercent: Number(data?.overallPassPercent ?? DEFAULTS.overallPassPercent),
  gradingScale: String(data?.gradingScale || DEFAULTS.gradingScale),
  maxGraceMarks: Number(data?.maxGraceMarks ?? DEFAULTS.maxGraceMarks),
  allowSupplementaryWithBacklogs: Boolean(data?.allowSupplementaryWithBacklogs ?? DEFAULTS.allowSupplementaryWithBacklogs),
})

const numOrBlank = (val) => (val === '' ? '' : Number(val))

const validateExamPolicy = (v) => {
  if (v.internalPassPercent === '' || !Number.isFinite(Number(v.internalPassPercent)) || v.internalPassPercent < 0 || v.internalPassPercent > 100) {
    return 'Internal Minimum Pass (%) must be between 0 and 100.'
  }
  if (v.externalPassPercent === '' || !Number.isFinite(Number(v.externalPassPercent)) || v.externalPassPercent < 0 || v.externalPassPercent > 100) {
    return 'External Minimum Pass (%) must be between 0 and 100.'
  }
  if (v.overallPassPercent === '' || !Number.isFinite(Number(v.overallPassPercent)) || v.overallPassPercent < 1 || v.overallPassPercent > 100) {
    return 'Overall Subject Pass (%) must be between 1 and 100.'
  }
  if (v.maxGraceMarks === '' || !Number.isFinite(Number(v.maxGraceMarks)) || v.maxGraceMarks < 0 || v.maxGraceMarks > 25) {
    return 'Maximum Grace Marks must be between 0 and 25.'
  }
  return ''
}

export default function CollegeExamPolicySettings() {
  return (
    <PolicySettingsShell
      title="Examination & Grading Policy"
      subtitle="Configure institutional pass thresholds, grading scale, grace marks, and supplementary backlog rules."
      cardTitle="Exam & Grading Rules"
      cardDescription="Applied across internal assessments, semester-end examinations, moderation, and grade memo generation."
      icon={Award}
      defaults={DEFAULTS}
      normalize={normalize}
      validate={validateExamPolicy}
      loadPolicy={globalSettingsApi.getExamPolicy}
      savePolicy={globalSettingsApi.saveExamPolicy}
      saveLabel="Save Exam Policy"
      entityName="Examination & Grading Policy"
      renderFields={({ values, setValues }) => (
        <>
          <label htmlFor="exam-internal-pass">
            <span>Internal Minimum Pass (%) *</span>
            <input id="exam-internal-pass" type="number" min={0} max={100} value={values.internalPassPercent}
              onChange={e => setValues(prev => ({ ...prev, internalPassPercent: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Minimum mid-term / internal marks % required.</small>
          </label>

          <label htmlFor="exam-external-pass">
            <span>External Minimum Pass (%) *</span>
            <input id="exam-external-pass" type="number" min={0} max={100} value={values.externalPassPercent}
              onChange={e => setValues(prev => ({ ...prev, externalPassPercent: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Minimum semester-end external exam % required.</small>
          </label>

          <label htmlFor="exam-overall-pass">
            <span>Overall Subject Pass (%) *</span>
            <input id="exam-overall-pass" type="number" min={1} max={100} value={values.overallPassPercent}
              onChange={e => setValues(prev => ({ ...prev, overallPassPercent: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Combined internal + external minimum pass percentage.</small>
          </label>

          <label htmlFor="exam-grading-scale">
            <span>Grading Scale *</span>
            <select id="exam-grading-scale" value={values.gradingScale}
              onChange={e => setValues(prev => ({ ...prev, gradingScale: e.target.value }))}>
              <option value="10-Point CGPA">10-Point CGPA</option>
              <option value="Percentage">Percentage</option>
              <option value="4-Point GPA">4-Point GPA</option>
            </select>
            <small className="ns-muted">Institutional GPA / percentage scale for memos and transcripts.</small>
          </label>

          <label htmlFor="exam-grace-marks">
            <span>Maximum Grace Marks</span>
            <input id="exam-grace-marks" type="number" min={0} max={25} value={values.maxGraceMarks}
              onChange={e => setValues(prev => ({ ...prev, maxGraceMarks: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Maximum moderation / grace marks permitted per subject or semester.</small>
          </label>

          <label className="ns-checkbox-field" htmlFor="exam-supplementary-backlogs">
            <input id="exam-supplementary-backlogs" type="checkbox" checked={Boolean(values.allowSupplementaryWithBacklogs)}
              onChange={e => setValues(prev => ({ ...prev, allowSupplementaryWithBacklogs: e.target.checked }))} />
            <span>Allow supplementary exam registration for active backlogs</span>
          </label>
        </>
      )}
    />
  )
}
