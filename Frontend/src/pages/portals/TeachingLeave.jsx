import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiAlertCircle, FiCalendar, FiCheck, FiCheckCircle, FiChevronDown, FiChevronUp, FiClock, FiDownload, FiEye, FiFileText, FiInfo, FiPaperclip, FiPlus, FiPrinter, FiSearch, FiUser, FiX } from 'react-icons/fi'
import { PortalDialog } from '../../components/portals/PortalUI.jsx'
import { teachingService as service } from '../../services/portals/teachingService.js'
import './teaching-leave.css'

const parseDate = value => new Date(`${value}T00:00:00`)
const formatDateFormatted = value => {
  if (!value) return '—'
  const date = parseDate(String(value).slice(0, 10))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
const academicYearForDate = value => {
  const date = parseDate(String(value || '').slice(0, 10))
  if (Number.isNaN(date.getTime())) return ''
  const start = date.getMonth() >= 5 ? date.getFullYear() : date.getFullYear() - 1
  return `${start}-${String(start + 1).slice(-2)}`
}
const normalizeAcademicYear = value => {
  const match = String(value || '').match(/(\d{4})\D+(\d{2,4})/)
  return match ? `${match[1]}-${match[2].slice(-2)}` : ''
}
const fullAcademicYear = value => {
  const normalized = normalizeAcademicYear(value)
  if (!normalized) return ''
  const startYear = Number(normalized.slice(0, 4))
  return `${startYear}-${startYear + 1}`
}
const currentAcademicYear = () => academicYearForDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()))
const normalizeStatus = value => {
  const status = String(value || '').trim().toLowerCase()
  return status ? status[0].toUpperCase() + status.slice(1) : 'Unknown'
}
const leaveDays = (from, to) => {
  const start = parseDate(from), end = parseDate(to)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0
  let count = 0
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const day = date.getDay(), saturdayOfMonth = Math.ceil(date.getDate() / 7)
    if (day !== 0 && !(day === 6 && [2, 4].includes(saturdayOfMonth))) count += 1
  }
  return count
}

export default function TeachingLeave({ summaryTarget }) {
  const [requests, setRequests] = useState([])
  const [leaveTypes, setLeaveTypes] = useState([])
  const [policies, setPolicies] = useState([])
  const [allPolicies, setAllPolicies] = useState([])
  const [balancesFromApi, setBalancesFromApi] = useState([])
  const [faculty, setFaculty] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [activeTab, setActiveTab] = useState('ALL')
  const [search, setSearch] = useState('')
  const [selectedYear, setSelectedYear] = useState(currentAcademicYear)
  const [showApplyModal, setShowApplyModal] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState(null)
  const [cancelModalItem, setCancelModalItem] = useState(null)
  const [showGuidelines, setShowGuidelines] = useState(false)
  const [showLeaveCategories, setShowLeaveCategories] = useState(false)
  const [toast, setToast] = useState('')
  const [form, setForm] = useState({ typeId: '', policyId: '', from: '', to: '', reason: '', substituteFaculty: '', workloadArrangement: '', documentName: '' })
  const [formErrors, setFormErrors] = useState({})

  const showToastMsg = message => {
    setToast(message)
    setTimeout(() => setToast(''), 4000)
  }
  const loadData = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const result = await service.getLeaveData()
      const typeRows = result.types.map(row => ({ ...row, id: String(row.id ?? row.leaveTypeId), name: row.name ?? row.leaveTypeName, code: row.code ?? row.leaveTypeCode ?? '', entitlement: Number(row.entitlement ?? 0) }))
      const policyRows = result.allPolicies.map(row => ({ ...row, id: String(row.id ?? row.policyId), academicYear: normalizeAcademicYear(row.academicYear) }))
      const activePolicyRows = result.policies.map(row => ({ ...row, id: String(row.id ?? row.policyId), academicYear: normalizeAcademicYear(row.academicYear) }))
      const typesById = new Map(typeRows.map(row => [row.id, row]))
      const policiesById = new Map(policyRows.map(row => [row.id, row]))
      const requestRows = result.requests.map(row => {
        const typeId = String(row.typeId ?? row.leaveTypeId ?? '')
        const policyId = String(row.policyId ?? '')
        const type = typesById.get(typeId), policy = policiesById.get(policyId)
        const from = String(row.from ?? row.fromDate ?? '').slice(0, 10)
        const to = String(row.to ?? row.toDate ?? '').slice(0, 10)
        return {
          ...row,
          id: String(row.requestId ?? row.id), recordId: row.id, typeId,
          typeName: row.leaveTypeName ?? type?.name ?? 'Leave type unavailable',
          typeCode: row.leaveTypeCode ?? type?.code ?? 'LEAVE', policyId,
          policyName: row.policyName ?? policy?.name ?? 'Policy unavailable',
          academicYear: policy?.academicYear || academicYearForDate(from),
          appliedDate: String(row.applied ?? row.appliedOn ?? '').slice(0, 10),
          from, to, days: Number(row.days) || 0, reason: row.reason || '',
          status: normalizeStatus(row.status), substituteFaculty: row.substituteFaculty || '',
          workloadArrangement: row.workloadArrangement || '', documentName: row.documentName || '',
          remarks: row.rejectionReason || row.remarks || '', timeline: [],
        }
      })
      setFaculty(result.me)
      setLeaveTypes(typeRows)
      setPolicies(activePolicyRows)
      setAllPolicies(policyRows)
      setBalancesFromApi(result.balances)
      setRequests(requestRows)
      setForm(current => ({
        ...current,
        typeId: current.typeId && typeRows.some(row => row.id === current.typeId) ? current.typeId : typeRows[0]?.id || '',
        policyId: current.policyId && activePolicyRows.some(row => row.id === current.policyId) ? current.policyId : activePolicyRows[0]?.id || '',
      }))
    } catch (error) {
      setLoadError(error.message || 'Unable to load leave data from the college service.')
    } finally { setLoading(false) }
  }
  useEffect(() => { loadData() }, [])

  const facultyName = faculty?.fullName || 'Faculty member'
  const facultyDept = [faculty?.departmentName, faculty?.department?.name, faculty?.department?.departmentName, typeof faculty?.department === 'string' ? faculty.department : '', faculty?.DepartmentName, faculty?.Department?.name, typeof faculty?.Department === 'string' ? faculty.Department : '', faculty?.deptName, faculty?.DeptName].find(value => typeof value === 'string' && value.trim()) || 'Department not assigned'
  const facultyDeptCode = [faculty?.departmentShortCode, faculty?.DepartmentShortCode, faculty?.departmentCode, faculty?.DepartmentCode, faculty?.deptCode, faculty?.DeptCode, faculty?.departmentAbbreviation, faculty?.DepartmentAbbreviation, faculty?.department?.shortCode, faculty?.Department?.shortCode, faculty?.department?.code, faculty?.Department?.code].find(value => typeof value === 'string' && value.trim())?.trim().toUpperCase() || (facultyDept === 'Department not assigned' ? '' : facultyDept.split(/[\s-]+/).filter(part => part && !['of', 'and', '&'].includes(part.toLowerCase())).map(part => part[0].replace(/[^a-z0-9]/gi, '')).join('').toUpperCase())
  const selectedPolicy = policies.find(policy => policy.id === form.policyId)
  const leaveAcademicYear = fullAcademicYear(selectedPolicy?.academicYear || selectedYear)
  const facultyEmpId = faculty?.employeeId || faculty?.facultyCode || '—'
  const balances = useMemo(() => balancesFromApi.map(row => {
    const typeId = String(row.leaveTypeId ?? row.typeId ?? '')
    const type = leaveTypes.find(item => item.id === typeId)
    const entitled = Number(row.entitlement ?? 0), used = Number(row.used ?? 0), pending = Number(row.pending ?? 0)
    return { ...type, id: typeId, name: row.leaveTypeName ?? type?.name ?? 'Leave type unavailable', code: row.leaveTypeCode ?? type?.code ?? 'LEAVE', entitlement: entitled, entitled, used, pending, available: Math.max(0, entitled - used - pending), description: type?.description || '' }
  }), [balancesFromApi, leaveTypes])
  const summaryMetrics = useMemo(() => ({
    totalEntitled: balances.reduce((sum, row) => sum + row.entitled, 0),
    totalUsed: balances.reduce((sum, row) => sum + row.used, 0),
    totalPending: balances.reduce((sum, row) => sum + row.pending, 0),
    totalAvailable: balances.reduce((sum, row) => sum + row.available, 0),
    pendingCount: requests.filter(row => row.status === 'Pending').length,
  }), [balances, requests])
  const yearOptions = [...new Set([currentAcademicYear(), ...allPolicies.map(row => row.academicYear), ...requests.map(row => row.academicYear)].filter(Boolean))].sort().reverse()
  const yearRequests = requests.filter(row => !selectedYear || row.academicYear === selectedYear)
  const filteredRequests = useMemo(() => yearRequests
    .filter(row => activeTab === 'ALL' || row.status === activeTab || (activeTab === 'Cancelled' && row.status === 'Rejected'))
    .filter(row => {
      const query = search.trim().toLowerCase()
      return !query || [row.id, row.typeName, row.reason].some(value => String(value || '').toLowerCase().includes(query))
    })
    .sort((a, b) => b.appliedDate.localeCompare(a.appliedDate)), [requests, selectedYear, activeTab, search])

  const handleSubmitApplication = async event => {
    event.preventDefault()
    const days = leaveDays(form.from, form.to)
    if (!form.typeId || !form.policyId || !form.from || !form.to || days <= 0 || form.reason.trim().length < 8) {
      setFormErrors({ submit: 'Choose an active leave type and policy, select valid dates with at least one working day, and enter a reason of at least 8 characters.' })
      return
    }
    setActionBusy(true)
    setFormErrors({})
    try {
      await service.requestLeave({ ...form, days })
      await loadData()
      setShowApplyModal(false)
      setForm(current => ({ ...current, from: '', to: '', reason: '', substituteFaculty: '', workloadArrangement: '', documentName: '' }))
      showToastMsg('Leave application submitted to the college service.')
    } catch (error) {
      setFormErrors({ submit: error.message || 'Unable to submit the leave application.' })
    } finally { setActionBusy(false) }
  }

  const handleConfirmCancel = async () => {
    if (!cancelModalItem || actionBusy) return
    setActionBusy(true)
    try {
      await service.cancelLeaveRequest(cancelModalItem.recordId)
      await loadData()
      setCancelModalItem(null)
      showToastMsg(`Leave request ${cancelModalItem.id} cancelled.`)
    } catch (error) {
      setLoadError(error.message || 'Unable to cancel this leave request.')
    } finally { setActionBusy(false) }
  }

  const handleExportCsv = () => {
    const filename = `faculty-leave-statement-${selectedYear}.csv`
    const headers = ['Request ID', 'Leave Type', 'From Date', 'To Date', 'Days', 'Status', 'Reason', 'Academic Year']
    const cell = value => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`
    const csvRows = filteredRequests.map(row => [row.id, row.typeName, row.from, row.to, row.days, row.status, row.reason, row.academicYear].map(cell).join(','))
    const content = [headers.map(cell).join(','), ...csvRows].join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url; link.download = filename; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToastMsg('Leave statement CSV exported.')
  }

  const summary = (
        <div className="tl-kpi-grid">
          <div className="tl-kpi-box">
            <div className="tl-kpi-icon tone-blue">
              <FiCalendar aria-hidden="true" />
            </div>
            <div className="tl-kpi-info">
              <small>Annual quota (days)</small>
              <strong>{summaryMetrics.totalEntitled}</strong>
              <span>Standard faculty allotment</span>
            </div>
          </div>

          <div className="tl-kpi-box highlight-green">
            <div className="tl-kpi-icon tone-green">
              <FiCheckCircle aria-hidden="true" />
            </div>
            <div className="tl-kpi-info">
              <small>Available (days)</small>
              <strong className="text-green">{summaryMetrics.totalAvailable}</strong>
              <span>Ready to avail</span>
            </div>
          </div>

          <div className="tl-kpi-box">
            <div className="tl-kpi-icon tone-purple">
              <FiClock aria-hidden="true" />
            </div>
            <div className="tl-kpi-info">
              <small>Used (days)</small>
              <strong>{summaryMetrics.totalUsed}</strong>
              <span>Sanctioned this session</span>
            </div>
          </div>

          <div className="tl-kpi-box">
            <div className="tl-kpi-icon tone-amber">
              <FiAlertCircle aria-hidden="true" />
            </div>
            <div className="tl-kpi-info">
              <small>Pending requests</small>
              <strong className="text-amber">{summaryMetrics.pendingCount}</strong>
              <span>Awaiting HOD decision</span>
            </div>
          </div>
        </div>

  )

  return (
    <div className="tl-container">
      {summaryTarget && createPortal(summary, summaryTarget)}
      {loadError && <p className="tl-field-error" role="alert">{loadError} <button type="button" onClick={loadData}>Retry</button></p>}
      {loading && <p role="status">Loading leave records from the college service…</p>}
      {/* Toast Notification */}
      {toast && (
        <div className="tl-toast" role="status">
          <FiCheckCircle aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Profile & KPI Summary Header */}
      <section className="tl-summary-card">
        <div className="tl-summary-hero">
          <div className="tl-faculty-identity">
            <div className="tl-faculty-avatar" aria-hidden="true">
              {facultyName.split(' ').map(p => p[0]).slice(0, 2).join('')}
            </div>
            <div className="tl-faculty-meta">
              <div className="tl-faculty-title-row">
                <h2>{facultyName}</h2>
                <span className="tl-badge-verified">Verified Teaching Faculty</span>
              </div>
              <p className="tl-faculty-sub">
                <span>{facultyDept}</span>
                <span className="tl-dot">·</span>
                <span className="tl-empid">{facultyEmpId}</span>
                <span className="tl-dot">·</span>
                <span className="tl-year-tag">Academic Year {selectedYear}</span>
              </p>
            </div>
          </div>

          <div className="tl-hero-actions">
            <button
              type="button"
              className="tl-btn-apply"
              onClick={() => {
                setFormErrors({})
                setShowApplyModal(true)
              }}
            >
              <FiPlus aria-hidden="true" />
              <span>Apply For Leave</span>
            </button>
          </div>
        </div>

        {!summaryTarget && summary}
      </section>

      {/* Quota Category Cards (Casual, Sick, Earned, On-Duty) */}
      <section className="tl-quotas-section">
        <div className="tl-section-header">
          <div>
            <h3>Leave Categories & Quota Breakdown</h3>
            <p>Active leave entitlements returned by the college service.</p>
          </div>
          <div className="tl-section-header-actions">
            <button
              type="button"
              className="tl-btn-categories-toggle"
              aria-expanded={showLeaveCategories}
              aria-controls="tl-quota-cards"
              onClick={() => setShowLeaveCategories(value => !value)}
            >
              <span>Leave Categories</span>
              {showLeaveCategories ? <FiChevronUp aria-hidden="true" /> : <FiChevronDown aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="tl-btn-guidelines"
              onClick={() => setShowGuidelines(!showGuidelines)}
            >
              <FiInfo aria-hidden="true" />
              <span>{showGuidelines ? 'Hide Policy Rules' : 'View Policy Rules'}</span>
              {showGuidelines ? <FiChevronUp /> : <FiChevronDown />}
            </button>
          </div>
        </div>

        {/* Collapsible Guidelines Box */}
        {showGuidelines && (
          <div className="tl-guidelines-box">
            <div className="tl-guidelines-head">
              <FiFileText aria-hidden="true" />
              <strong>Leave policy records</strong>
            </div>
            <ul>
              {policies.map(policy => <li key={policy.id}><FiCheck aria-hidden="true" /><span>{policy.name} · {policy.academicYear || 'Academic year unavailable'} · {formatDateFormatted(policy.from)} – {formatDateFormatted(policy.to)}</span></li>)}
            </ul>
          </div>
        )}

        {showLeaveCategories && <div id="tl-quota-cards" className="tl-quota-cards-grid">
          {balances.map(b => {
            const pctUsed = b.entitled > 0 ? Math.min(100, (b.used / b.entitled) * 100) : 0
            const pctPending = b.entitled > 0 ? Math.min(100 - pctUsed, (b.pending / b.entitled) * 100) : 0

            return (
              <div key={b.id} className="tl-quota-card">
                <div className="tl-quota-top">
                  <div>
                    <span className="tl-code-pill">{b.code}</span>
                    <strong className="tl-quota-name">{b.name}</strong>
                  </div>
                  <span className="tl-avail-count">{b.available} Left</span>
                </div>

                <div className="tl-quota-bar-bg" title={`Used: ${b.used}, Pending: ${b.pending}, Available: ${b.available}`}>
                  <div className="tl-quota-bar-fill used" style={{ width: `${pctUsed}%` }} />
                  <div className="tl-quota-bar-fill pending" style={{ width: `${pctPending}%` }} />
                </div>

                <div className="tl-quota-breakdown">
                  <span>Used: <strong>{b.used}</strong></span>
                  <span>Pending: <strong>{b.pending}</strong></span>
                  <span>Total: <strong>{b.entitled}</strong></span>
                </div>

                <div className="tl-quota-footer">
                  <small className="tl-quota-desc">{b.description}</small>
                  <button
                    type="button"
                    className="tl-btn-quick-apply"
                    onClick={() => {
                      setForm(prev => ({ ...prev, typeId: b.id }))
                      setFormErrors({})
                      setShowApplyModal(true)
                    }}
                    title={`Apply for ${b.name}`}
                  >
                    Apply {b.code}
                  </button>
                </div>
              </div>
            )
          })}
        </div>}
      </section>

      {/* Leave Applications Management Card */}
      <section className="tl-main-card">
        {/* Navigation Tabs and Quick Actions */}
        <div className="tl-nav-bar">
          <div className="tl-tabs" role="tablist">
            {[
              { id: 'ALL', label: 'All Applications', count: yearRequests.length },
              { id: 'Pending', label: 'Pending Review', count: yearRequests.filter(r => r.status === 'Pending').length },
              { id: 'Approved', label: 'Approved Leaves', count: yearRequests.filter(r => r.status === 'Approved').length },
              { id: 'Cancelled', label: 'Cancelled / Rejected', count: yearRequests.filter(r => ['Cancelled', 'Rejected'].includes(r.status)).length }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`tl-tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="tl-tab-count">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="tl-export-actions">
            <button
              type="button"
              className="tl-btn-ghost"
              onClick={() => window.print()}
              title="Print Leave Statement"
            >
              <FiPrinter aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              className="tl-btn-ghost"
              onClick={handleExportCsv}
              title="Download CSV Statement"
            >
              <FiDownload aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Search and Filters Toolbar */}
        <div className="tl-toolbar">
          <div className="tl-search-wrap">
            <FiSearch aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by reason or leave type..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search applications"
            />
          </div>

          <div className="tl-toolbar-right">
            <select
              className="tl-select"
              value={selectedYear}
              onChange={e => setSelectedYear(e.target.value)}
              aria-label="Filter by Academic Year"
            >
              {yearOptions.map(year => <option key={year} value={year}>Academic Year {year}</option>)}
            </select>

            <span className="tl-count-pill">
              Showing {filteredRequests.length} {filteredRequests.length === 1 ? 'record' : 'records'}
            </span>
          </div>
        </div>

        {/* Requests Table */}
        <div className="tl-table-wrap">
          <table className="tl-table">
            <thead>
              <tr>
                <th scope="col">Application ID</th>
                <th scope="col">Leave Category</th>
                <th scope="col">Duration & Dates</th>
                <th scope="col">Reason & Substitute Faculty</th>
                <th scope="col">Applied On</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.length > 0 ? (
                filteredRequests.map(row => {
                  const isPending = row.status === 'Pending'
                  const isApproved = row.status === 'Approved'
                  const isCancelled = row.status === 'Cancelled'
                  const isRejected = row.status === 'Rejected'

                  return (
                    <tr key={row.id}>
                      <td>
                        <span className="tl-id-cell">{row.id}</span>
                      </td>

                      <td>
                        <span className={`tl-type-pill type-${String(row.typeCode).toLowerCase()}`}>
                          {row.typeName}
                        </span>
                      </td>

                      <td>
                        <div className="tl-duration-cell">
                          <strong>
                            {row.days} {row.days === 1 ? 'Day' : 'Days'} {row.isHalfDay && <small className="tl-half-tag">({row.session})</small>}
                          </strong>
                          <span>{formatDateFormatted(row.from)} {row.from !== row.to && `– ${formatDateFormatted(row.to)}`}</span>
                        </div>
                      </td>

                      <td>
                        <div className="tl-reason-cell">
                          <p className="tl-reason-text">{row.reason}</p>
                          {row.substituteFaculty && (
                            <small className="tl-sub-tag">
                              <FiUser aria-hidden="true" /> Alt: {row.substituteFaculty.split('(')[0].trim()}
                            </small>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className="tl-applied-cell">{formatDateFormatted(row.appliedDate)}</span>
                      </td>

                      <td>
                        <span className={`tl-status-chip status-${row.status.toLowerCase()}`}>
                          {isPending && <FiClock aria-hidden="true" />}
                          {isApproved && <FiCheckCircle aria-hidden="true" />}
                          {isCancelled && <FiX aria-hidden="true" />}
                          {isRejected && <FiAlertCircle aria-hidden="true" />}
                          <span>{row.status}</span>
                        </span>
                      </td>

                      <td>
                        <div className="tl-row-actions">
                          <button
                            type="button"
                            className="tl-btn-icon"
                            onClick={() => setSelectedDetail(row)}
                            aria-label={`View leave application ${row.id}`}
                            title="View Application Details & Approval Flow"
                          >
                            <FiEye aria-hidden="true" />
                          </button>

                          {isPending && (
                            <button
                              type="button"
                              className="tl-btn-icon danger"
                              onClick={() => setCancelModalItem(row)}
                              title="Cancel this pending leave application"
                            >
                              <FiX aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={7} className="tl-empty">
                    <FiCalendar aria-hidden="true" />
                    <strong>No leave applications found</strong>
                    <p>There are no leave requests matching your current filter or search criteria.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==========================================================================
          MODALS / DIALOGS
          ========================================================================== */}

      {/* Apply For Leave Modal */}
      {showApplyModal && (
        <PortalDialog
          title="Apply For Faculty Leave"
          onClose={() => setShowApplyModal(false)}
        >
          <form className="tl-apply-form" onSubmit={handleSubmitApplication}>
            <div className="tl-dialog-subtitle">
              <span>Faculty Member · {facultyDeptCode} ({leaveAcademicYear})</span>
            </div>
            {formErrors.submit && <p className="tl-field-error" role="alert">{formErrors.submit}</p>}
            <div className="tl-form-group tl-apply-policy"><label>Academic leave policy *</label><div className="tl-select-wrap"><select value={form.policyId} onChange={event => setForm(current => ({ ...current, policyId: event.target.value }))} required>{policies.map(policy => <option key={policy.id} value={policy.id}>{policy.name}</option>)}</select><FiChevronDown aria-hidden="true" /></div></div>

            {/* Leave Category Selector */}
            <div className="tl-form-group tl-apply-category">
              <label>Leave Category *</label>
              <div className="tl-select-wrap"><select
                value={form.typeId}
                onChange={e => setForm({ ...form, typeId: e.target.value })}
                required
              >
                {balances.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code}) — {b.available} Days Available
                  </option>
                ))}
              </select><FiChevronDown aria-hidden="true" /></div>
              {formErrors.typeId && <span className="tl-field-error">{formErrors.typeId}</span>}
            </div>

            {/* Leave dates and working-day count */}
            <div className="tl-form-group tl-apply-dates">
              <div className="tl-date-fields">
                <label>From Date *</label>
                <label>To Date *</label>
                <input aria-label="Leave start date" type="date" value={form.from} onChange={event => setForm(current => ({ ...current, from: event.target.value }))} required />
                <input aria-label="Leave end date" type="date" value={form.to} min={form.from || undefined} onChange={event => setForm(current => ({ ...current, to: event.target.value }))} required />
              </div>
            </div>

            {/* Substitute Faculty (Teaching specific feature) */}
            <div className="tl-form-group tl-apply-alternate">
              <label>Alternate Teaching Arrangement (Substitute Faculty)</label>
              <input
                type="text"
                placeholder="e.g. Substitute faculty name"
                value={form.substituteFaculty}
                onChange={e => setForm({ ...form, substituteFaculty: e.target.value })}
              />
              <span className="tl-field-hint"><FiInfo aria-hidden="true" />Provide the faculty name who will handle your classes during your leave.</span>
            </div>

            {/* Workload Handover Details */}
            <div className="tl-form-group tl-apply-workload">
              <label>Class / Lab Workload Handover Details (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Period 2 Circuit Theory Lecture & Period 4 Simulation Lab"
                value={form.workloadArrangement}
                onChange={e => setForm({ ...form, workloadArrangement: e.target.value })}
              />
              <span className="tl-field-hint"><FiInfo aria-hidden="true" />Mention the classes/labs and related handover notes.</span>
            </div>

            {/* Reason */}
            <div className="tl-form-group tl-apply-reason">
              <label>Reason for Leave *</label>
              <textarea
                rows={2}
                placeholder="Provide a clear explanation for this leave application..."
                value={form.reason}
                onChange={e => setForm({ ...form, reason: e.target.value })}
                required
              />
              <span className="tl-field-hint"><FiInfo aria-hidden="true" />Minimum 8 characters are required.</span>
              <span className="tl-field-hint tl-working-days">Working Days: {form.from && form.to ? leaveDays(form.from, form.to) : 0}</span>
            </div>

            {/* Attachment File Input */}
            <div className="tl-form-group tl-apply-document">
              <label>Supporting Document (Medical Cert / Invitation - Optional)</label>
              <div className="tl-file-picker">
                <FiPaperclip aria-hidden="true" />
                <span>{form.documentName || 'Choose PDF or image file (optional)'}</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={e => setForm({ ...form, documentName: e.target.files[0]?.name || '' })}
                />
              </div>
              <span className="tl-field-hint"><FiInfo aria-hidden="true" />Upload a medical certificate, invitation, or any relevant document (if applicable).</span>
            </div>

            {/* Form Actions */}
            <div className="portal-actions tl-apply-actions">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary"
                disabled={actionBusy || loading || !policies.length || !balances.length}
              >
                Submit Leave Application
              </button>
            </div>
          </form>
        </PortalDialog>
      )}

      {/* View Details Modal */}
      {selectedDetail && (
        <PortalDialog
          title={`Leave Application · ${selectedDetail.id}`}
          onClose={() => setSelectedDetail(null)}
        >
          <div className="tl-detail-content">
            <div className="tl-detail-banner">
              <div>
                <span className={`tl-type-pill type-${selectedDetail.typeCode.toLowerCase()}`}>
                  {selectedDetail.typeName}
                </span>
                <h3>{selectedDetail.days} Day(s) Leave</h3>
                <p className="tl-detail-dates">
                  {formatDateFormatted(selectedDetail.from)} {selectedDetail.from !== selectedDetail.to && `– ${formatDateFormatted(selectedDetail.to)}`}
                  {selectedDetail.isHalfDay && ` (${selectedDetail.session})`}
                </p>
              </div>
              <span className={`tl-status-chip status-${selectedDetail.status.toLowerCase()}`}>
                {selectedDetail.status}
              </span>
            </div>

            <dl className="tl-detail-grid">
              <div>
                <dt>Faculty Name</dt>
                <dd>{facultyName} ({facultyEmpId})</dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{facultyDept}</dd>
              </div>
              <div>
                <dt>Applied On</dt>
                <dd>{formatDateFormatted(selectedDetail.appliedDate)}</dd>
              </div>
              <div>
                <dt>Policy Applied</dt>
                <dd>{selectedDetail.policyName}</dd>
              </div>
              <div className="tl-span-2">
                <dt>Reason for Leave</dt>
                <dd className="tl-detail-reason">{selectedDetail.reason}</dd>
              </div>
              <div className="tl-span-2">
                <dt>Alternate Teaching Arrangement</dt>
                <dd>{selectedDetail.substituteFaculty || 'None specified'}</dd>
              </div>
              {selectedDetail.workloadArrangement && (
                <div className="tl-span-2">
                  <dt>Class Handover Notes</dt>
                  <dd>{selectedDetail.workloadArrangement}</dd>
                </div>
              )}
              {selectedDetail.documentName && (
                <div className="tl-span-2">
                  <dt>Attached Document</dt>
                  <dd className="tl-doc-line">
                    <FiPaperclip aria-hidden="true" />
                    <span>{selectedDetail.documentName}</span>
                  </dd>
                </div>
              )}
              {selectedDetail.remarks && (
                <div className="tl-span-2">
                  <dt>Department Decision Remarks</dt>
                  <dd className="tl-remarks-box">{selectedDetail.remarks}</dd>
                </div>
              )}
            </dl>

            {/* Approval Workflow Timeline */}
            <div className="tl-timeline-wrap">
              <h4>Approval Workflow Timeline</h4>
              <ol className="tl-timeline">
                {selectedDetail.timeline?.length ? selectedDetail.timeline.map((step, idx) => (
                  <li key={idx} className={step.status}>
                    <div className="tl-timeline-dot" />
                    <div className="tl-timeline-body">
                      <strong>{step.step}</strong>
                      <span className="tl-timeline-meta">{step.actor} · {step.date}</span>
                    </div>
                  </li>
                )) : <li><div className="tl-timeline-body"><strong>No approval timeline was returned by the leave service.</strong></div></li>}
              </ol>
            </div>

            <div className="portal-actions">
              <button type="button" onClick={() => setSelectedDetail(null)}>
                Close
              </button>
            </div>
          </div>
        </PortalDialog>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelModalItem && (
        <PortalDialog
          title="Cancel Leave Application?"
          onClose={() => setCancelModalItem(null)}
        >
          <div className="tl-cancel-dialog">
            <FiAlertCircle className="tl-cancel-icon" aria-hidden="true" />
            <p>
              Are you sure you want to cancel leave application <strong>{cancelModalItem.id}</strong> ({cancelModalItem.typeName} for {cancelModalItem.days} day(s))?
            </p>
            <p className="tl-cancel-note">
              The <strong>{cancelModalItem.days} day(s)</strong> will be immediately restored to your available {cancelModalItem.typeName} balance.
            </p>

            <div className="portal-actions">
              <button type="button" onClick={() => setCancelModalItem(null)}>
                Keep Application
              </button>
              <button
                type="button"
                className="danger"
                disabled={actionBusy}
                onClick={handleConfirmCancel}
              >
                Yes, Cancel Leave
              </button>
            </div>
          </div>
        </PortalDialog>
      )}
    </div>
  )
}
