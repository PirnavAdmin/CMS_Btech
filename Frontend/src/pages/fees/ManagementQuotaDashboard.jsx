import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FiCheckCircle,
  FiEdit2,
  FiLayers,
  FiPieChart,
  FiRefreshCw,
  FiSave,
  FiSearch,
  FiUsers,
} from 'react-icons/fi'
import PageHeader from '../../components/PageHeader'
import ExportMenu from '../../components/ExportMenu'
import EmptyState from '../../components/EmptyState'
import FeeWorkspaceTabs from './FeeWorkspaceTabs'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { feeCollectionApi } from '../../api/apiEndpoints'

function formatPercent(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return 'Not Configured'
  return `${Number.isInteger(num) ? num : Number(num.toFixed(2))}%`
}

function formatNumber(value) {
  const num = Number(value)
  return Number.isFinite(num) ? num.toLocaleString() : '0'
}

export default function ManagementQuotaDashboard() {
  const academic = useAcademic()
  const { canAction } = useScreenAccess()
  const canEdit = canAction('/fees', 'edit')

  const contextScopeKey = `${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}`
  const [yearSelection, setYearSelection] = useState({
    scope: contextScopeKey,
    value: academic.selectedAcademicYearId || '',
  })
  const selectedYear = yearSelection.scope === contextScopeKey
    ? yearSelection.value
    : (academic.selectedAcademicYearId || '')

  const [search, setSearch] = useState('')
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(Boolean(academic.selectedCollegeId))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)

  const [selectedScopeKey, setSelectedScopeKey] = useState('')
  const [intakeInput, setIntakeInput] = useState('')
  const [quotaPctInput, setQuotaPctInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const yearOptions = useMemo(
    () =>
      (academic.academicYears || []).map((y) => ({
        id: String(y.academicYearId || y.id),
        name: y.academicYearName || y.name,
      })),
    [academic.academicYears],
  )

  const loadQuotaStats = useCallback(async (collegeId, yearId, signal) => {
    const params = { collegeId }
    if (yearId) params.academicYearId = yearId
    const data = await feeCollectionApi.managementQuota(params)
    if (!signal?.cancelled) {
      setDashboard(data)
    }
  }, [])

  useEffect(() => {
    const collegeId = academic.selectedCollegeId
    if (!collegeId) return undefined
    const signal = { cancelled: false }
    Promise.resolve()
      .then(() => {
        if (signal.cancelled) return
        setLoading(true)
        setError('')
        return loadQuotaStats(collegeId, selectedYear, signal)
      })
      .catch((err) => {
        if (!signal.cancelled) {
          setError(err?.message || 'Unable to load management quota seat data.')
        }
      })
      .finally(() => {
        if (!signal.cancelled) setLoading(false)
      })
    return () => {
      signal.cancelled = true
    }
  }, [academic.selectedCollegeId, selectedYear, refreshTick, loadQuotaStats])

  const allRows = useMemo(() => {
    const list = []
    for (const dept of dashboard?.departments || []) {
      const branches = dept.branches || []
      if (branches.length > 0) {
        for (const branch of branches) {
          const scope = String(branch.resolvedConfigScope || '').toUpperCase()
          const isDisallowedScope = scope === 'UNCONFIGURED' || scope.startsWith('DEPARTMENT')
          const isExplicitlyUnconfigured = branch.isQuotaConfigured === false
          const rawPct = branch.managementQuotaPercentage
          const hasPctValue =
            rawPct !== null &&
            rawPct !== undefined &&
            String(rawPct).trim() !== '' &&
            Number.isFinite(Number(rawPct))
          const hasBranchConfig = !isDisallowedScope && !isExplicitlyUnconfigured && hasPctValue

          const intake = branch.intakeCapacity ?? null
          const pct = hasBranchConfig ? Number(rawPct) : null
          const hasIntake = intake !== null
          const hasPct = pct !== null
          const mgmtSeats = hasIntake && hasPct
            ? Math.floor((Number(intake) * Number(pct)) / 100)
            : null
          const filled = Number(branch.filledManagementSeats ?? 0)
          const filledPct = mgmtSeats !== null && mgmtSeats > 0
            ? Math.round((filled * 10000) / mgmtSeats) / 100
            : null
          const available = mgmtSeats !== null ? Math.max(0, mgmtSeats - filled) : null
          const isOverfilled = mgmtSeats !== null ? filled > mgmtSeats : filled > 0
          const overfilledBy = mgmtSeats !== null ? Math.max(0, filled - mgmtSeats) : filled

          list.push({
            key: `${dept.departmentId}:${branch.branchId}`,
            departmentId: dept.departmentId,
            departmentCode: dept.departmentCode,
            departmentName: dept.departmentName,
            courseId: branch.courseId,
            branchId: branch.branchId,
            hasBranchConfig,
            branchDisplay: branch.courseCode
              ? (branch.branchCode && branch.branchCode !== dept.departmentCode
                  ? `${branch.courseCode} · ${branch.branchCode}`
                  : branch.courseCode)
              : (branch.branchCode || branch.branchName),
            branchName: branch.branchName,
            optionLabel: `${dept.departmentCode} — ${branch.branchCode}${branch.courseCode ? ` (${branch.courseCode})` : ''}`,
            intakeCapacity: intake,
            managementQuotaPercentage: pct,
            managementSeats: mgmtSeats,
            filledSeats: filled,
            filledPercentage: filledPct,
            availableSeats: available,
            isOverfilled,
            overfilledBy,
          })
        }
      } else {
        const hasIntake = Boolean(dept.isIntakeConfigured) && dept.totalIntake != null
        const intake = hasIntake ? dept.totalIntake : null
        const pct = dept.managementQuotaPercentage ?? null
        const hasPct = pct !== null
        const mgmtSeats = hasIntake && hasPct
          ? Math.floor((Number(intake) * Number(pct)) / 100)
          : null
        const filled = Number(dept.filledManagementSeats ?? 0)
        const filledPct = mgmtSeats !== null && mgmtSeats > 0
          ? Math.round((filled * 10000) / mgmtSeats) / 100
          : null
        const available = mgmtSeats !== null ? Math.max(0, mgmtSeats - filled) : null
        const isOverfilled = mgmtSeats !== null ? filled > mgmtSeats : filled > 0
        const overfilledBy = mgmtSeats !== null ? Math.max(0, filled - mgmtSeats) : filled

        list.push({
          key: `${dept.departmentId}:dept`,
          departmentId: dept.departmentId,
          departmentCode: dept.departmentCode,
          departmentName: dept.departmentName,
          courseId: 0,
          branchId: 0,
          hasBranchConfig: false,
          branchDisplay: 'No Active Branch',
          branchName: '',
          optionLabel: `${dept.departmentCode} — ${dept.departmentName} (No Active Branch)`,
          intakeCapacity: intake,
          managementQuotaPercentage: pct,
          managementSeats: mgmtSeats,
          filledSeats: filled,
          filledPercentage: filledPct,
          availableSeats: available,
          isOverfilled,
          overfilledBy,
        })
      }
    }
    return list
  }, [dashboard])

  const configuredRows = useMemo(
    () => allRows.filter((row) => row.hasBranchConfig),
    [allRows],
  )

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return configuredRows
    return configuredRows.filter((row) =>
      `${row.departmentCode} ${row.departmentName} ${row.branchDisplay} ${row.branchName}`
        .toLowerCase()
        .includes(q),
    )
  }, [configuredRows, search])

  const activeScopeRow = useMemo(
    () => allRows.find((r) => r.key === selectedScopeKey) || null,
    [allRows, selectedScopeKey],
  )

  const handleSelectRowForConfig = (row) => {
    setSelectedScopeKey(row.key)
    setIntakeInput(row.intakeCapacity !== null ? String(row.intakeCapacity) : '')
    setQuotaPctInput(row.managementQuotaPercentage !== null ? String(row.managementQuotaPercentage) : '')
    setFormError('')
    setNotice('')
  }

  const handleScopeChange = (nextKey) => {
    const matched = allRows.find((r) => r.key === nextKey)
    if (matched) {
      handleSelectRowForConfig(matched)
    } else {
      setSelectedScopeKey('')
      setIntakeInput('')
      setQuotaPctInput('')
      setFormError('')
    }
  }

  const handleSaveConfig = async (e) => {
    e.preventDefault()
    if (!activeScopeRow) {
      setFormError('Select a Department / Branch to configure.')
      return
    }

    const hasIntakeValue = intakeInput.trim() !== ''
    const hasPctValue = quotaPctInput.trim() !== ''
    if (!hasIntakeValue && !hasPctValue) {
      setFormError('Enter Total Intake, Management %, or both.')
      return
    }

    let parsedIntake = null
    if (hasIntakeValue) {
      if (!activeScopeRow.branchId) {
        setFormError('Selected department has no active branch to store Total Intake.')
        return
      }
      const num = Number(intakeInput)
      if (!Number.isInteger(num) || num < 0 || num > 100000) {
        setFormError('Enter a valid whole-number Total Intake (0 or higher).')
        return
      }
      parsedIntake = num
    }

    let parsedPct = null
    if (hasPctValue) {
      const num = Number(quotaPctInput)
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        setFormError('Enter a valid Management Quota % between 0 and 100.')
        return
      }
      parsedPct = Math.round(num * 100) / 100
    }

    setSaving(true)
    setFormError('')
    setNotice('')
    try {
      const updated = await feeCollectionApi.updateManagementQuotaConfig({
        collegeId: Number(academic.selectedCollegeId),
        departmentId: activeScopeRow.departmentId,
        courseId: activeScopeRow.courseId || 0,
        branchId: activeScopeRow.branchId || 0,
        academicYearId: selectedYear ? Number(selectedYear) : 0,
        intakeCapacity: parsedIntake,
        managementQuotaPercentage: parsedPct,
      })
      setDashboard(updated)
      setNotice(`Saved Management Quota configuration for ${activeScopeRow.optionLabel}.`)
    } catch (err) {
      const apiMessage =
        err?.response?.data?.message ||
        err?.backendMessage ||
        err?.message ||
        'Unable to save management quota configuration.'
      setFormError(apiMessage)
    } finally {
      setSaving(false)
    }
  }

  const exportRows = useMemo(
    () =>
      filteredRows.map((r) => ({
        department: r.departmentCode,
        branch: r.branchDisplay,
        totalIntake: r.intakeCapacity !== null ? r.intakeCapacity : 'Not Configured',
        managementPercentage: r.managementQuotaPercentage !== null ? formatPercent(r.managementQuotaPercentage) : 'Not Configured',
        managementSeats: r.managementSeats !== null ? r.managementSeats : 'Not Configured',
        filledSeats: r.isOverfilled ? `${r.filledSeats} (Overfilled)` : r.filledSeats,
        filledPercentage: r.filledPercentage !== null ? formatPercent(r.filledPercentage) : 'Not Configured',
        availableSeats: r.availableSeats !== null ? r.availableSeats : 'Not Configured',
      })),
    [filteredRows],
  )

  const exportColumns = [
    { label: 'Department', key: 'department', value: 'department' },
    { label: 'Branch', key: 'branch', value: 'branch' },
    { label: 'Total Intake', key: 'totalIntake', value: 'totalIntake' },
    { label: 'Management %', key: 'managementPercentage', value: 'managementPercentage' },
    { label: 'Management Seats', key: 'managementSeats', value: 'managementSeats' },
    { label: 'Filled Seats', key: 'filledSeats', value: 'filledSeats' },
    { label: 'Filled %', key: 'filledPercentage', value: 'filledPercentage' },
    { label: 'Available Seats', key: 'availableSeats', value: 'availableSeats' },
  ]

  const selectedYearLabel =
    yearOptions.find((y) => y.id === String(selectedYear))?.name ||
    dashboard?.academicYearName ||
    'All Academic Years'

  return (
    <div className="fm-page-container fm-management-quota-page">
      <PageHeader
        title="Management Quota Seat Filling"
        subtitle="Simple department and branch-wise management quota seats, filled admissions, and available seats."
        secondaryActions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
            >
              <FiRefreshCw aria-hidden="true" /> Refresh
            </button>
            <ExportMenu
              rows={exportRows}
              columns={exportColumns}
              filename={`Management_Quota_${selectedYearLabel.replace(/\s+/g, '_')}`}
              title={`Management Quota Seat Filling (${selectedYearLabel})`}
              loading={loading}
              unavailable={error}
            />
          </div>
        }
      />

      <FeeWorkspaceTabs
        tabs={[
          { label: 'Directory', to: '/fees/students', active: false, icon: FiUsers },
          { label: 'Receipts', to: '/fees/students/receipts', active: false, icon: FiLayers },
          { label: 'Upload Fee Reimbursement List', to: '/fees/reimbursement', active: false, icon: FiCheckCircle },
          { label: 'Management Quota', to: '/fees/management-quota', active: true, icon: FiPieChart },
        ]}
      />

      {!academic.selectedCollegeId ? (
        <EmptyState
          title="Select a college"
          description="Choose a college from the workspace header to view and configure management quota seats."
        />
      ) : (
        <div className="fm-workspace">
          {notice && (
            <div className="fm-context-notice" role="status" style={{ marginBottom: '12px' }}>
              <FiCheckCircle aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="fm-error-banner" role="alert" style={{ marginBottom: '12px' }}>
              {error}
            </div>
          )}

          {canEdit && (
            <form className="fm-quota-simple-form" onSubmit={handleSaveConfig} aria-label="Configure management quota">
              <div className="fm-quota-simple-form__fields">
                <label className="fm-quota-field">
                  <span>Department / Branch</span>
                  <select
                    aria-label="Department / Branch"
                    value={selectedScopeKey}
                    onChange={(e) => handleScopeChange(e.target.value)}
                    disabled={saving || allRows.length === 0}
                  >
                    <option value="">Select department / branch...</option>
                    {allRows.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.optionLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fm-quota-field">
                  <span>Total Intake</span>
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    step="1"
                    placeholder="Not Configured"
                    aria-label="Total Intake"
                    value={intakeInput}
                    onChange={(e) => setIntakeInput(e.target.value)}
                    disabled={saving || !activeScopeRow || !activeScopeRow.branchId}
                  />
                </label>

                <label className="fm-quota-field">
                  <span>Management Quota %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="Not Configured"
                    aria-label="Management Quota %"
                    value={quotaPctInput}
                    onChange={(e) => setQuotaPctInput(e.target.value)}
                    disabled={saving || !activeScopeRow}
                  />
                </label>

                <div className="fm-quota-field fm-quota-field--action">
                  <button
                    type="submit"
                    className="erp-btn erp-btn--primary"
                    disabled={saving || !activeScopeRow}
                  >
                    <FiSave aria-hidden="true" /> {saving ? 'Saving...' : 'Save Configuration'}
                  </button>
                </div>
              </div>

              {formError && (
                <div className="fm-error-banner" role="alert" style={{ marginTop: '10px' }}>
                  {formError}
                </div>
              )}
            </form>
          )}

          <div className="course-toolbar" style={{ marginBottom: '14px' }}>
            <label className="course-search">
              <FiSearch aria-hidden="true" />
              <input
                type="text"
                placeholder="Search department or branch..."
                aria-label="Search departments"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>

            <select
              aria-label="Academic Year"
              value={selectedYear}
              onChange={(e) => setYearSelection({ scope: contextScopeKey, value: e.target.value })}
            >
              <option value="">All Academic Years</option>
              {yearOptions.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="fm-request-state" role="status">Loading management quota data...</div>
          ) : configuredRows.length === 0 ? (
            <EmptyState
              title="No Management Quota configurations found for this academic year."
              description={canEdit
                ? 'Select a department and branch above to configure Management Quota %.'
                : 'No branches have an active Management Quota configuration for the selected academic year.'}
            />
          ) : filteredRows.length === 0 ? (
            <EmptyState
              title="No matching configurations found"
              description="Adjust your search or academic year selection."
            />
          ) : (
            <div className="fm-table-wrap">
              <table className="fm-table fm-quota-table">
                <thead>
                  <tr>
                    <th>Department</th>
                    <th>Branch</th>
                    <th className="fm-text-right">Total Intake</th>
                    <th className="fm-text-right">Management %</th>
                    <th className="fm-text-right">Management Seats</th>
                    <th className="fm-text-right">Filled Seats</th>
                    <th className="fm-text-right">Filled %</th>
                    <th className="fm-text-right">Available Seats</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.key} className={row.key === selectedScopeKey ? 'is-selected' : undefined}>
                      <td>
                        <strong>{row.departmentCode}</strong>
                        <small className="fm-cell-sub" style={{ display: 'block' }}>{row.departmentName}</small>
                      </td>
                      <td>
                        <strong>{row.branchDisplay}</strong>
                        {row.branchName && row.branchName !== row.branchDisplay && (
                          <small className="fm-cell-sub" style={{ display: 'block' }}>{row.branchName}</small>
                        )}
                      </td>
                      <td className="fm-text-right">
                        {row.intakeCapacity !== null ? (
                          <strong>{formatNumber(row.intakeCapacity)}</strong>
                        ) : (
                          <span className="fm-quota-not-configured">Not Configured</span>
                        )}
                      </td>
                      <td className="fm-text-right">
                        <div className="fm-quota-pct-cell">
                          {row.managementQuotaPercentage !== null ? (
                            <strong>{formatPercent(row.managementQuotaPercentage)}</strong>
                          ) : (
                            <span className="fm-quota-not-configured">Not Configured</span>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className="fm-quota-edit-btn"
                              aria-label={`Edit ${row.optionLabel}`}
                              title="Load into configuration form"
                              onClick={() => handleSelectRowForConfig(row)}
                            >
                              <FiEdit2 aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="fm-text-right">
                        {row.managementSeats !== null ? (
                          <strong>{formatNumber(row.managementSeats)}</strong>
                        ) : (
                          <span className="fm-quota-not-configured">Not Configured</span>
                        )}
                      </td>
                      <td className="fm-text-right">
                        <strong>{formatNumber(row.filledSeats)}</strong>
                        {row.isOverfilled && (
                          <span className="fm-quota-overfilled-flag" role="status">
                            Overfilled{row.managementSeats !== null ? ` (+${row.overfilledBy})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="fm-text-right">
                        {row.filledPercentage !== null ? (
                          formatPercent(row.filledPercentage)
                        ) : (
                          <span className="fm-quota-not-configured">Not Configured</span>
                        )}
                      </td>
                      <td className="fm-text-right">
                        {row.availableSeats !== null ? (
                          <strong>{formatNumber(row.availableSeats)}</strong>
                        ) : (
                          <span className="fm-quota-not-configured">Not Configured</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="fm-report-data-note" style={{ marginTop: '12px' }}>
            Management Seats = FLOOR(Total Intake × Management % / 100). Filled Seats count distinct active students from approved, non-deleted Management quota admissions only.
          </p>
        </div>
      )}
    </div>
  )
}
