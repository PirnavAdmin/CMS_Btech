import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookOpenCheck, Edit2, Eye, Plus, Search, ShieldCheck, Star, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import { showError, showSuccess } from '../../utils/toast.js'
import './NumberSeriesSettings.css'

const BLANK_FORM = {
  regulationCode: '',
  regulationName: '',
  effectiveFromYear: new Date().getFullYear(),
  effectiveToYear: '',
  totalCredits: 160,
  durationYears: 4,
  totalSemesters: 8,
  minAttendancePercent: 75,
  condonationMinPercent: 65,
  internalPassPercent: 35,
  externalPassPercent: 35,
  overallPassPercent: 40,
  gradingScale: '10-Point CGPA',
  minCreditsForPromotionPercent: 50,
  maxBacklogsForPromotion: 4,
  maxSupplementaryAttempts: 6,
  allowGraceMarks: true,
  maxGraceMarks: 5,
  isDefault: false,
  status: 'Active',
  description: '',
}

const numOrBlank = (val) => (val === '' || val == null ? '' : Number(val))

const validateRegulation = (v, existingRows = []) => {
  const code = String(v.regulationCode || '').trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(code)) {
    return 'Regulation Code must be 2–20 uppercase letters, numbers, hyphens, or underscores (e.g. R22).'
  }
  const duplicate = existingRows.find(
    (r) => String(r.regulationCode || '').trim().toUpperCase() === code && Number(r.regulationId) !== Number(v.regulationId || 0)
  )
  if (duplicate) {
    return `Regulation Code ${code} already exists.`
  }
  if (!String(v.regulationName || '').trim()) {
    return 'Regulation Name is required.'
  }
  const fromYear = Number(v.effectiveFromYear)
  if (!Number.isInteger(fromYear) || fromYear < 1990 || fromYear > 2100) {
    return 'Effective From Year must be between 1990 and 2100.'
  }
  if (v.effectiveToYear !== '' && v.effectiveToYear != null) {
    const toYear = Number(v.effectiveToYear)
    if (!Number.isInteger(toYear) || toYear < fromYear || toYear > 2100) {
      return 'Effective To Year must be on or after Effective From Year.'
    }
  }
  const totalCredits = Number(v.totalCredits)
  if (!Number.isInteger(totalCredits) || totalCredits < 1 || totalCredits > 300) {
    return 'Total Credits must be between 1 and 300.'
  }
  const durationYears = Number(v.durationYears)
  if (!Number.isInteger(durationYears) || durationYears < 1 || durationYears > 8) {
    return 'Duration (Years) must be between 1 and 8.'
  }
  const totalSemesters = Number(v.totalSemesters)
  if (!Number.isInteger(totalSemesters) || totalSemesters < 1 || totalSemesters > 16) {
    return 'Total Semesters must be between 1 and 16.'
  }
  if (totalSemesters < durationYears) {
    return `Total Semesters (${totalSemesters}) cannot be less than Duration (${durationYears} Years).`
  }
  const minAtt = Number(v.minAttendancePercent)
  const condMin = Number(v.condonationMinPercent)
  if (!Number.isFinite(minAtt) || minAtt < 0 || minAtt > 100) {
    return 'Minimum Attendance (%) must be between 0 and 100.'
  }
  if (!Number.isFinite(condMin) || condMin < 0 || condMin > 100) {
    return 'Condonation Minimum (%) must be between 0 and 100.'
  }
  if (condMin >= minAtt) {
    return `Condonation Minimum (${condMin}%) must be below Minimum Attendance (${minAtt}%).`
  }
  if (
    v.internalPassPercent === '' || v.internalPassPercent < 0 || v.internalPassPercent > 100 ||
    v.externalPassPercent === '' || v.externalPassPercent < 0 || v.externalPassPercent > 100 ||
    v.overallPassPercent === '' || v.overallPassPercent < 0 || v.overallPassPercent > 100
  ) {
    return 'Internal, External, and Overall pass percentages must be between 0 and 100.'
  }
  if (v.minCreditsForPromotionPercent === '' || v.minCreditsForPromotionPercent < 0 || v.minCreditsForPromotionPercent > 100) {
    return 'Minimum Credits for Promotion (%) must be between 0 and 100.'
  }
  if (v.maxBacklogsForPromotion === '' || v.maxBacklogsForPromotion < 0 || v.maxBacklogsForPromotion > 40) {
    return 'Max Active Backlogs for Promotion must be between 0 and 40.'
  }
  if (v.maxSupplementaryAttempts === '' || v.maxSupplementaryAttempts < 0 || v.maxSupplementaryAttempts > 20) {
    return 'Max Supplementary Attempts must be between 0 and 20.'
  }
  if (v.allowGraceMarks && (v.maxGraceMarks === '' || v.maxGraceMarks < 0 || v.maxGraceMarks > 25)) {
    return 'Max Grace Marks must be between 0 and 25.'
  }
  if (v.isDefault && v.status === 'Inactive') {
    return 'An Inactive regulation cannot be set as the default regulation.'
  }
  return ''
}

export default function CollegeRegulationsSettings() {
  const { selectedCollegeId, selectedCollege, selectedAcademicYear } = useAcademic()
  const { canAction } = useScreenAccess()
  const collegeId = String(selectedCollegeId || selectedCollege?.id || selectedCollege?.collegeId || '').trim()
  const canEdit = canAction('/settings', 'edit') || canAction('/college-institution-management', 'edit')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(() => Boolean(collegeId))
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [viewing, setViewing] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const collegeName = selectedCollege?.name || selectedCollege?.collegeName || ''
  const yearName = selectedAcademicYear?.name || selectedAcademicYear?.academicYearName || ''

  const load = async () => {
    if (!collegeId) return
    setLoading(true)
    setError('')
    try {
      const data = await globalSettingsApi.getRegulations(collegeId)
      setRows(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err?.message || 'Unable to load academic regulations.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!collegeId) return undefined
    load()
    return undefined
  }, [collegeId]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => rows.filter(row => {
    const q = query.trim().toLowerCase()
    const matchesQ = !q || `${row.regulationCode} ${row.regulationName} ${row.gradingScale} ${row.description}`.toLowerCase().includes(q)
    const matchesStatus = statusFilter === 'ALL' || String(row.status || 'Active').toUpperCase() === statusFilter
    return matchesQ && matchesStatus
  }), [rows, query, statusFilter])

  const openAdd = () => {
    setFormError('')
    setEditing({ ...BLANK_FORM })
  }

  const openEdit = (row) => {
    setFormError('')
    setEditing({
      regulationId: row.regulationId,
      regulationCode: row.regulationCode || '',
      regulationName: row.regulationName || '',
      effectiveFromYear: row.effectiveFromYear ?? new Date().getFullYear(),
      effectiveToYear: row.effectiveToYear ?? '',
      totalCredits: row.totalCredits ?? 160,
      durationYears: row.durationYears ?? 4,
      totalSemesters: row.totalSemesters ?? 8,
      minAttendancePercent: row.minAttendancePercent ?? 75,
      condonationMinPercent: row.condonationMinPercent ?? 65,
      internalPassPercent: row.internalPassPercent ?? 35,
      externalPassPercent: row.externalPassPercent ?? 35,
      overallPassPercent: row.overallPassPercent ?? 40,
      gradingScale: row.gradingScale || '10-Point CGPA',
      minCreditsForPromotionPercent: row.minCreditsForPromotionPercent ?? 50,
      maxBacklogsForPromotion: row.maxBacklogsForPromotion ?? 4,
      maxSupplementaryAttempts: row.maxSupplementaryAttempts ?? 6,
      allowGraceMarks: Boolean(row.allowGraceMarks),
      maxGraceMarks: row.maxGraceMarks ?? 5,
      isDefault: Boolean(row.isDefault),
      status: row.status || 'Active',
      description: row.description || '',
    })
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (!canEdit || !collegeId || !editing || saving) return
    const validationErr = validateRegulation(editing, rows)
    if (validationErr) {
      setFormError(validationErr)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const payload = {
        regulationCode: String(editing.regulationCode || '').trim().toUpperCase(),
        regulationName: String(editing.regulationName || '').trim(),
        effectiveFromYear: Number(editing.effectiveFromYear),
        effectiveToYear: editing.effectiveToYear === '' || editing.effectiveToYear == null ? null : Number(editing.effectiveToYear),
        totalCredits: Number(editing.totalCredits),
        durationYears: Number(editing.durationYears),
        totalSemesters: Number(editing.totalSemesters),
        minAttendancePercent: Number(editing.minAttendancePercent),
        condonationMinPercent: Number(editing.condonationMinPercent),
        internalPassPercent: Number(editing.internalPassPercent),
        externalPassPercent: Number(editing.externalPassPercent),
        overallPassPercent: Number(editing.overallPassPercent),
        gradingScale: editing.gradingScale,
        minCreditsForPromotionPercent: Number(editing.minCreditsForPromotionPercent),
        maxBacklogsForPromotion: Number(editing.maxBacklogsForPromotion),
        maxSupplementaryAttempts: Number(editing.maxSupplementaryAttempts),
        allowGraceMarks: Boolean(editing.allowGraceMarks),
        maxGraceMarks: editing.allowGraceMarks ? Number(editing.maxGraceMarks) : 0,
        isDefault: Boolean(editing.isDefault),
        status: editing.status === 'Inactive' ? 'Inactive' : 'Active',
        description: String(editing.description || '').trim(),
      }
      if (editing.regulationId) {
        await globalSettingsApi.updateRegulation(editing.regulationId, payload, collegeId)
        showSuccess(`Regulation ${payload.regulationCode} updated successfully.`)
      } else {
        await globalSettingsApi.createRegulation(payload, collegeId)
        showSuccess(`Regulation ${payload.regulationCode} created successfully.`)
      }
      setEditing(null)
      await load()
    } catch (err) {
      setFormError(err?.message || 'Unable to save academic regulation.')
    } finally {
      setSaving(false)
    }
  }

  const handleSetDefault = async (row) => {
    if (!canEdit || !collegeId || !row || row.isDefault || row.status !== 'Active' || saving) return
    setSaving(true)
    try {
      await globalSettingsApi.updateRegulation(row.regulationId, {
        regulationCode: row.regulationCode,
        regulationName: row.regulationName,
        effectiveFromYear: Number(row.effectiveFromYear),
        effectiveToYear: row.effectiveToYear ?? null,
        totalCredits: Number(row.totalCredits),
        durationYears: Number(row.durationYears),
        totalSemesters: Number(row.totalSemesters),
        minAttendancePercent: Number(row.minAttendancePercent),
        condonationMinPercent: Number(row.condonationMinPercent),
        internalPassPercent: Number(row.internalPassPercent),
        externalPassPercent: Number(row.externalPassPercent),
        overallPassPercent: Number(row.overallPassPercent),
        gradingScale: row.gradingScale || '10-Point CGPA',
        minCreditsForPromotionPercent: Number(row.minCreditsForPromotionPercent),
        maxBacklogsForPromotion: Number(row.maxBacklogsForPromotion),
        maxSupplementaryAttempts: Number(row.maxSupplementaryAttempts),
        allowGraceMarks: Boolean(row.allowGraceMarks),
        maxGraceMarks: row.allowGraceMarks ? Number(row.maxGraceMarks) : 0,
        isDefault: true,
        status: 'Active',
        description: String(row.description || '').trim(),
      }, collegeId)
      showSuccess(`${row.regulationCode} is now the default regulation.`)
      setViewing(null)
      await load()
    } catch (err) {
      showError(err?.message || 'Unable to set default regulation.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!canEdit || !collegeId || !deleting || saving) return
    setSaving(true)
    try {
      await globalSettingsApi.deleteRegulation(deleting.regulationId, collegeId)
      showSuccess(`Regulation ${deleting.regulationCode} deleted.`)
      setDeleting(null)
      await load()
    } catch (err) {
      showError(err?.message || 'Unable to delete regulation.')
      setDeleting(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardLayout>
      <main className="configuration-workspace ns-workspace">
        <PageHeader
          title="Academic Regulations"
          subtitle="Define B.Tech curriculum regulations (e.g. R20, R22, R24) with batch cycles, credit norms, attendance, grading, and promotion rules."
          secondaryActions={
            <>
              <Link className="erp-btn erp-btn--secondary" to="/settings">
                <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
              </Link>
              {canEdit && collegeId && (
                <button type="button" className="erp-btn erp-btn--primary" onClick={openAdd}>
                  <Plus size={15} aria-hidden="true" /> Add Regulation
                </button>
              )}
            </>
          }
        />

        <p className="ns-context">
          Working context: <strong>{collegeName || 'No college selected'}</strong>
          {yearName ? <> · <strong>{yearName}</strong></> : null}
        </p>

        {!collegeId ? (
          <AsyncState status="empty" title="Select a working college" message="Select a working college under Global Settings to manage academic regulations." />
        ) : loading ? (
          <AsyncState status="loading" title="Loading academic regulations…" />
        ) : error ? (
          <AsyncState status="error" message={error} onRetry={load} />
        ) : (
          <section className="ns-directory">
            {!canEdit && (
              <div className="ns-unavailable-banner" role="status" style={{ margin: '12px' }}>
                <ShieldCheck aria-hidden="true" />
                <div>
                  <strong>Read-only access</strong>
                  <p>Your role has view access only. An administrator with Global Settings edit permission is required to modify regulations.</p>
                </div>
              </div>
            )}

            <div className="ns-toolbar" style={{ padding: '12px 16px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
              <label className="ns-search" style={{ flex: '1 1 240px', display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid var(--border)', borderRadius: '8px', padding: '0 10px', background: 'var(--input-bg)' }}>
                <Search size={15} aria-hidden="true" />
                <input
                  aria-label="Search academic regulations"
                  placeholder="Search regulation code, title, or grading scale..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  style={{ border: 0, background: 'transparent', width: '100%', minHeight: '36px', outline: 'none' }}
                />
              </label>
              <div style={{ display: 'flex', gap: '6px' }} role="group" aria-label="Filter by status">
                {[['ALL', 'All'], ['ACTIVE', 'Active'], ['INACTIVE', 'Inactive']].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    className={`erp-btn ${statusFilter === val ? 'erp-btn--primary' : 'erp-btn--secondary'}`}
                    onClick={() => setStatusFilter(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-scroll" style={{ overflowX: 'auto' }}>
              <table className="erp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr>
                    <th>Regulation</th>
                    <th>Batch Scope</th>
                    <th>Credits / Duration</th>
                    <th>Attendance</th>
                    <th>Pass / Scale</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {!filtered.length && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No academic regulations match the selected filters.
                      </td>
                    </tr>
                  )}
                  {filtered.map(row => (
                    <tr key={row.regulationId}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <strong>{row.regulationCode}</strong>
                          {row.isDefault && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 6px', borderRadius: '999px', fontSize: '11px', fontWeight: 600, background: '#edf3ea', color: '#2c4327' }}>
                              <Star size={10} aria-hidden="true" /> Default
                            </span>
                          )}
                        </div>
                        <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>{row.regulationName}</small>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.effectiveFromYear} – {row.effectiveToYear || 'Present'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.totalCredits} Cr · {row.durationYears}Y/{row.totalSemesters}S</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.minAttendancePercent}% <small style={{ color: 'var(--text-muted)' }}>(Cond. {row.condonationMinPercent}%)</small></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.overallPassPercent}% · {row.gradingScale}</td>
                      <td>
                        <span className={`reg-status-badge ${row.status === 'Active' ? 'reg-status-badge--active' : 'reg-status-badge--inactive'}`}>
                          ● {row.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', whiteSpace: 'nowrap' }}>
                          <button type="button" className="erp-btn erp-btn--secondary" aria-label={`View ${row.regulationCode}`} onClick={() => setViewing(row)}>
                            <Eye size={14} aria-hidden="true" /> View
                          </button>
                          {canEdit && (
                            <>
                              {!row.isDefault && row.status === 'Active' && (
                                <button
                                  type="button"
                                  className="erp-btn erp-btn--secondary"
                                  disabled={saving}
                                  aria-label={`Set ${row.regulationCode} as default`}
                                  onClick={() => handleSetDefault(row)}
                                >
                                  <Star size={14} aria-hidden="true" /> Set Default
                                </button>
                              )}
                              <button type="button" className="erp-btn erp-btn--secondary" aria-label={`Edit ${row.regulationCode}`} onClick={() => openEdit(row)}>
                                <Edit2 size={14} aria-hidden="true" /> Edit
                              </button>
                              <button
                                type="button"
                                className="erp-btn erp-btn--secondary"
                                disabled={Boolean(row.isDefault)}
                                title={row.isDefault ? 'Default regulation cannot be deleted' : `Delete ${row.regulationCode}`}
                                aria-label={`Delete ${row.regulationCode}`}
                                onClick={() => setDeleting(row)}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {viewing && (
          <ViewDialog
            title={`${viewing.regulationCode} · ${viewing.regulationName}`}
            subtitle={viewing.isDefault ? 'Default Regulation' : `${viewing.status} Regulation`}
            icon={BookOpenCheck}
            maxWidth="780px"
            showExport={false}
            onClose={() => setViewing(null)}
            footerActions={
              canEdit && (
                <>
                  {!viewing.isDefault && viewing.status === 'Active' && (
                    <button type="button" className="erp-btn erp-btn--secondary" disabled={saving} onClick={() => handleSetDefault(viewing)}>
                      <Star size={14} aria-hidden="true" /> Set as Default
                    </button>
                  )}
                  <button type="button" className="erp-btn erp-btn--primary" onClick={() => { const r = viewing; setViewing(null); openEdit(r) }}>
                    <Edit2 size={14} aria-hidden="true" /> Edit Regulation
                  </button>
                </>
              )
            }
          >
            <div className="reg-view-shell">
              <div className="reg-view-banner">
                <div className="reg-view-banner-meta">
                  <span className="reg-view-code">{viewing.regulationCode}</span>
                  <span className={`reg-status-badge ${viewing.status === 'Active' ? 'reg-status-badge--active' : 'reg-status-badge--inactive'}`}>
                    ● {viewing.status}
                  </span>
                  {viewing.isDefault && (
                    <span className="reg-default-pill">
                      <Star size={11} aria-hidden="true" /> Default for New Admissions
                    </span>
                  )}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Batch Applicability: <strong>{viewing.effectiveFromYear} – {viewing.effectiveToYear || 'Ongoing'}</strong>
                </span>
              </div>

              <section className="reg-view-section">
                <h3 className="reg-view-section-title">Curriculum &amp; Batch Structure</h3>
                <dl className="reg-view-grid">
                  <div className="reg-view-tile"><dt>Regulation Code</dt><dd>{viewing.regulationCode}</dd></div>
                  <div className="reg-view-tile"><dt>Batch Scope</dt><dd>{viewing.effectiveFromYear} – {viewing.effectiveToYear || 'Ongoing'}</dd></div>
                  <div className="reg-view-tile"><dt>Program Duration</dt><dd>{viewing.durationYears} Years ({viewing.totalSemesters} Semesters)</dd></div>
                  <div className="reg-view-tile"><dt>Total Credits</dt><dd>{viewing.totalCredits} Credits</dd></div>
                  <div className="reg-view-tile"><dt>Grading Scale</dt><dd>{viewing.gradingScale}</dd></div>
                </dl>
              </section>

              <section className="reg-view-section">
                <h3 className="reg-view-section-title">Attendance &amp; Promotion Norms</h3>
                <dl className="reg-view-grid">
                  <div className="reg-view-tile"><dt>Attendance Eligibility</dt><dd>{viewing.minAttendancePercent}%</dd></div>
                  <div className="reg-view-tile"><dt>Condonation Floor</dt><dd>{viewing.condonationMinPercent}%</dd></div>
                  <div className="reg-view-tile"><dt>Credit Promotion Norm</dt><dd>{viewing.minCreditsForPromotionPercent}% min credits</dd></div>
                  <div className="reg-view-tile"><dt>Max Backlogs for Promotion</dt><dd>{viewing.maxBacklogsForPromotion} Backlogs</dd></div>
                </dl>
              </section>

              <section className="reg-view-section">
                <h3 className="reg-view-section-title">Examination &amp; Grace Rules</h3>
                <dl className="reg-view-grid">
                  <div className="reg-view-tile"><dt>Internal / External Pass</dt><dd>{viewing.internalPassPercent}% / {viewing.externalPassPercent}%</dd></div>
                  <div className="reg-view-tile"><dt>Overall Pass</dt><dd>{viewing.overallPassPercent}%</dd></div>
                  <div className="reg-view-tile"><dt>Max Supplementary Attempts</dt><dd>{viewing.maxSupplementaryAttempts}</dd></div>
                  <div className="reg-view-tile"><dt>Grace Marks</dt><dd>{viewing.allowGraceMarks ? `Up to ${viewing.maxGraceMarks} marks` : 'Not allowed'}</dd></div>
                </dl>
              </section>

              {viewing.description && (
                <section className="reg-view-section">
                  <h3 className="reg-view-section-title">Regulation Notes</h3>
                  <div className="reg-view-notes">{viewing.description}</div>
                </section>
              )}
            </div>
          </ViewDialog>
        )}

        {editing && (
          <ViewDialog
            title={editing.regulationId ? `Edit Regulation · ${editing.regulationCode}` : 'Add Academic Regulation'}
            subtitle="Configure batch applicability, credit totals, attendance, exam pass norms, and promotion rules."
            icon={BookOpenCheck}
            maxWidth="840px"
            showExport={false}
            busy={saving}
            onClose={() => !saving && setEditing(null)}
            footerContent={
              <>
                <button type="button" className="erp-btn erp-btn--secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" form="regulation-editor-form" className="erp-btn erp-btn--primary" disabled={saving}>
                  {saving ? 'Saving…' : editing.regulationId ? 'Save Regulation' : 'Create Regulation'}
                </button>
              </>
            }
          >
            {formError && (
              <div className="ns-unavailable-banner" role="alert" style={{ marginBottom: '12px' }}>
                <ShieldCheck aria-hidden="true" />
                <div><strong>Validation Notice</strong><p>{formError}</p></div>
              </div>
            )}
            <form id="regulation-editor-form" onSubmit={handleSave} noValidate>
              <fieldset className="ns-form-grid ns-form-editable" disabled={saving}>
                <div className="reg-form-section">Curriculum &amp; Batch Applicability</div>
                <label htmlFor="reg-code">
                  <span>Regulation Code *</span>
                  <input id="reg-code" type="text" required maxLength={20} placeholder="e.g. R22, R24"
                    value={editing.regulationCode}
                    onChange={e => setEditing(prev => ({ ...prev, regulationCode: e.target.value.toUpperCase() }))} />
                </label>
                <label htmlFor="reg-name">
                  <span>Regulation Name *</span>
                  <input id="reg-name" type="text" required maxLength={150} placeholder="e.g. B.Tech R22 Academic Regulations"
                    value={editing.regulationName}
                    onChange={e => setEditing(prev => ({ ...prev, regulationName: e.target.value }))} />
                </label>
                <label htmlFor="reg-from-year">
                  <span>Effective From Batch Year *</span>
                  <input id="reg-from-year" type="number" min={1990} max={2100} required
                    value={editing.effectiveFromYear}
                    onChange={e => setEditing(prev => ({ ...prev, effectiveFromYear: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-to-year">
                  <span>Effective To Batch Year (Optional)</span>
                  <input id="reg-to-year" type="number" min={1990} max={2100} placeholder="Leave blank if ongoing"
                    value={editing.effectiveToYear}
                    onChange={e => setEditing(prev => ({ ...prev, effectiveToYear: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-credits">
                  <span>Total Credits Required *</span>
                  <input id="reg-credits" type="number" min={1} max={300} required
                    value={editing.totalCredits}
                    onChange={e => setEditing(prev => ({ ...prev, totalCredits: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-duration">
                  <span>Duration (Years) *</span>
                  <input id="reg-duration" type="number" min={1} max={8} required
                    value={editing.durationYears}
                    onChange={e => {
                      const nextYears = numOrBlank(e.target.value)
                      setEditing(prev => ({
                        ...prev,
                        durationYears: nextYears,
                        ...(Number.isInteger(nextYears) && nextYears >= 1 && nextYears <= 8 && Number(prev.totalSemesters) === Number(prev.durationYears) * 2
                          ? { totalSemesters: nextYears * 2 }
                          : {}),
                      }))
                    }} />
                </label>
                <label htmlFor="reg-semesters">
                  <span>Total Semesters *</span>
                  <input id="reg-semesters" type="number" min={1} max={16} required
                    value={editing.totalSemesters}
                    onChange={e => setEditing(prev => ({ ...prev, totalSemesters: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-scale">
                  <span>Grading Scale *</span>
                  <select id="reg-scale" value={editing.gradingScale}
                    onChange={e => setEditing(prev => ({ ...prev, gradingScale: e.target.value }))}>
                    <option value="10-Point CGPA">10-Point CGPA</option>
                    <option value="Percentage">Percentage</option>
                    <option value="4-Point GPA">4-Point GPA</option>
                  </select>
                </label>
                <div className="reg-form-section">Attendance &amp; Promotion Norms</div>
                <label htmlFor="reg-min-att">
                  <span>Minimum Attendance (%) *</span>
                  <input id="reg-min-att" type="number" min={0} max={100} required
                    value={editing.minAttendancePercent}
                    onChange={e => setEditing(prev => ({ ...prev, minAttendancePercent: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-cond-min">
                  <span>Condonation Minimum (%) *</span>
                  <input id="reg-cond-min" type="number" min={0} max={100} required
                    value={editing.condonationMinPercent}
                    onChange={e => setEditing(prev => ({ ...prev, condonationMinPercent: numOrBlank(e.target.value) }))} />
                </label>
                <div className="reg-form-section">Examination &amp; Grading Rules</div>
                <label htmlFor="reg-int-pass">
                  <span>Internal Pass (%) *</span>
                  <input id="reg-int-pass" type="number" min={0} max={100} required
                    value={editing.internalPassPercent}
                    onChange={e => setEditing(prev => ({ ...prev, internalPassPercent: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-ext-pass">
                  <span>External Pass (%) *</span>
                  <input id="reg-ext-pass" type="number" min={0} max={100} required
                    value={editing.externalPassPercent}
                    onChange={e => setEditing(prev => ({ ...prev, externalPassPercent: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-ovr-pass">
                  <span>Overall Pass (%) *</span>
                  <input id="reg-ovr-pass" type="number" min={0} max={100} required
                    value={editing.overallPassPercent}
                    onChange={e => setEditing(prev => ({ ...prev, overallPassPercent: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-min-credits">
                  <span>Promotion Min Credits (%) *</span>
                  <input id="reg-min-credits" type="number" min={0} max={100} required
                    value={editing.minCreditsForPromotionPercent}
                    onChange={e => setEditing(prev => ({ ...prev, minCreditsForPromotionPercent: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-max-backlogs">
                  <span>Max Backlogs for Promotion *</span>
                  <input id="reg-max-backlogs" type="number" min={0} max={40} required
                    value={editing.maxBacklogsForPromotion}
                    onChange={e => setEditing(prev => ({ ...prev, maxBacklogsForPromotion: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-max-supp">
                  <span>Max Supplementary Attempts *</span>
                  <input id="reg-max-supp" type="number" min={0} max={20} required
                    value={editing.maxSupplementaryAttempts}
                    onChange={e => setEditing(prev => ({ ...prev, maxSupplementaryAttempts: numOrBlank(e.target.value) }))} />
                </label>
                <label htmlFor="reg-status">
                  <span>Status *</span>
                  <select id="reg-status" value={editing.status}
                    onChange={e => setEditing(prev => ({ ...prev, status: e.target.value }))}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </label>
                <label htmlFor="reg-grace-marks">
                  <span>Max Grace Marks</span>
                  <input id="reg-grace-marks" type="number" min={0} max={25} disabled={!editing.allowGraceMarks}
                    value={editing.allowGraceMarks ? editing.maxGraceMarks : 0}
                    onChange={e => setEditing(prev => ({ ...prev, maxGraceMarks: numOrBlank(e.target.value) }))} />
                </label>
                <label className="ns-checkbox-field" htmlFor="reg-allow-grace">
                  <input id="reg-allow-grace" type="checkbox" checked={Boolean(editing.allowGraceMarks)}
                    onChange={e => setEditing(prev => ({ ...prev, allowGraceMarks: e.target.checked }))} />
                  <span>Allow grace marks for borderline pass</span>
                </label>
                <label className="ns-checkbox-field" htmlFor="reg-is-default">
                  <input id="reg-is-default" type="checkbox" checked={Boolean(editing.isDefault)}
                    onChange={e => setEditing(prev => ({ ...prev, isDefault: e.target.checked }))} />
                  <span>Set as Default Regulation for new admissions</span>
                </label>
                <label className="ns-form-wide" htmlFor="reg-desc">
                  <span>Regulation Notes / Summary</span>
                  <textarea id="reg-desc" rows={2} maxLength={500}
                    value={editing.description}
                    onChange={e => setEditing(prev => ({ ...prev, description: e.target.value }))} />
                </label>
              </fieldset>
            </form>
          </ViewDialog>
        )}

        {deleting && (
          <ViewDialog
            title={`Delete Regulation ${deleting.regulationCode}?`}
            maxWidth="480px"
            showExport={false}
            busy={saving}
            onClose={() => !saving && setDeleting(null)}
            footerContent={
              <>
                <button type="button" className="erp-btn erp-btn--secondary" disabled={saving} onClick={() => setDeleting(null)}>Cancel</button>
                <button type="button" className="erp-btn erp-btn--primary" disabled={saving} onClick={handleDelete}>
                  {saving ? 'Deleting…' : 'Confirm Delete'}
                </button>
              </>
            }
          >
            <p>Are you sure you want to delete <strong>{deleting.regulationCode} — {deleting.regulationName}</strong>? Existing student admission records retain their regulation code text.</p>
          </ViewDialog>
        )}
      </main>
    </DashboardLayout>
  )
}
