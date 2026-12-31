import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiAward, FiBriefcase, FiCalendar, FiCheck, FiClock, FiDollarSign, FiDownload, FiEye, FiFileText, FiInfo, FiLayers, FiPlus, FiSearch, FiUpload, FiUsers } from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout'
import ViewDialog from '../../components/ViewDialog'
import FilterPanel from '../../components/FilterPanel'
import ExportMenu from '../../components/ExportMenu'
import TablePagination from '../../components/TablePagination'
import ScopedModuleNotice from '../../components/ScopedModuleNotice'
import { ProjectSelect } from '../../components/SearchableSelect'
import { useAcademic } from '../../context/AcademicContext'
import { API_BASE_URL, authenticatedRequest, blobRequest } from '../../api/apiEndpoints'
import { useScreenAccess } from '../../auth/ScreenAccess'
import useScopedModule from '../../services/useScopedModule'
import * as api from '../../services/scopedModulesService'
import {
  applicationTransitions, applyTimePreset, canFinalizeSelection, driveTransitions, offerTransitions, placementDate,
  placementDateLabel, placementDateOnlyLabel, placementLocalInput, placementLpaHint, placementMoney, placementMoneyRange, placementUtc, validatePlacementForm,
} from '../../utils/placementWorkflow'
import { CampusServiceEmpty, CampusServiceHeader, CampusServiceViews } from './CampusServiceUI'
import '../staff-portal/staff-leave.css'
import './PlacementWorkspace.css'

const route = '/placement'
const companyIndustries = ['IT', 'Core', 'Banking', 'Manufacturing', 'Other']
const empty = { companies: [], drives: [], applications: [], interviews: [], offers: [], students: [], rules: [], eligibility: [], relatedErrors: {} }
const tabs = [
  ['drives', 'Recruitment Drives', FiBriefcase], ['companies', 'Companies', FiLayers], ['applications', 'Applications', FiFileText],
  ['interviews', 'Interviews', FiCalendar], ['offers', 'Offers & Placements', FiAward],
]
const emptyCopy = {
  drives: 'Register at least one company first, then create a drive and set its registration dates.',
  companies: 'Add recruiting partner companies here so you can launch campus drives under them.',
  applications: 'Confirm student eligibility on an open drive, then submit or review student applications.',
  interviews: 'Shortlist eligible applications and schedule Aptitude, Technical, or HR rounds.',
  offers: 'Mark interviewed students Selected, issue and track offer letters, and confirm final joining.',
}
const singular = { drives: 'drive', companies: 'company', applications: 'application', interviews: 'interview', offers: 'offer' }
const headings = {
  drives: [['title', 'Job Title'], ['company', 'Company'], ['jobLocation', 'Location'], ['employmentTypeLabel', 'Type'], ['package', 'Salary'], ['vacancies', 'Vacancies'], ['driveStartAt', 'Drive Date'], ['status', 'Status']],
  companies: [['name', 'Company Name'], ['industry', 'Industry'], ['contactPerson', 'Contact Person'], ['contactEmail', 'Email'], ['contactPhone', 'Phone'], ['totalDrives', 'Total Drives'], ['status', 'Status']],
  applications: [['studentName', 'Student Name'], ['rollNumber', 'Roll / Registration No.'], ['branch', 'Branch'], ['semesterBatch', 'Semester / Batch'], ['companyName', 'Company'], ['role', 'Job Role'], ['eligibilityLabel', 'Eligibility'], ['status', 'Application Status']],
  interviews: [['studentName', 'Student'], ['companyName', 'Company'], ['role', 'Job Role'], ['roundName', 'Interview Round'], ['scheduledAt', 'Date & Time'], ['modeVenue', 'Mode / Venue'], ['status', 'Status']],
  offers: [['studentName', 'Student'], ['companyName', 'Company'], ['role', 'Job Role'], ['package', 'Offered CTC'], ['offerDate', 'Offer Date'], ['offerStatus', 'Offer Status'], ['joiningDate', 'Joining Date'], ['placementStatus', 'Placement Status']],
}
const clean = value => value == null || value === '' ? '—' : String(value)
const status = value => api.statusCode(value)
const label = value => api.statusLabel(value)
const numeric = value => value === '' || value == null ? null : Number(value)
const finalApplication = row => ['SELECTED', 'REJECTED', 'WITHDRAWN'].includes(status(row.applicationStatus || row.status))

export default function PlacementWorkspace({ embedded = false, initialTab = 'drives' } = {}) {
  const academic = useAcademic()
  return <PlacementContent key={`${academic.selectedCollegeId}:${academic.selectedAcademicYearId}:${initialTab}:${embedded}`} academic={academic} embedded={embedded} initialTab={initialTab} />
}

function PlacementContent({ academic, embedded = false, initialTab = 'drives' }) {
  const navigate = useNavigate()
  const { selectedCollegeId: collegeId, selectedAcademicYearId: academicYearId } = academic
  const [tab, setTab] = useState(initialTab)
  const scope = { collegeId, academicYearId, area: tab, enabled: Boolean(collegeId) }
  const { data, state, reload, mutate } = useScopedModule(api.loadPlacements, scope, empty)
  const { canAction } = useScreenAccess()
  useEffect(() => {
    setTab(initialTab)
    setFilters({ query: '', companyId: '', driveId: '', branchId: '', date: '', round: '', batch: '', eligibility: '', status: '', placementStatus: '' })
    setPage(1)
  }, [initialTab])
  const [filters, setFilters] = useState({ query: '', companyId: '', driveId: '', branchId: '', date: '', round: '', batch: '', eligibility: '', status: '', placementStatus: '' })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])
  const [selectedAppIds, setSelectedAppIds] = useState([])
  const canCreate = canAction(route, 'create')
  const canEdit = canAction(route, 'edit')
  const canDelete = canAction(route, 'delete')
  const ready = key => !state.loading && !state.waitingForContext && !state.error && !data.resourceErrors?.[key]
  const branches = academic.branches || []
  const branchOptions = formatBranchOptions(branches, academic.courses)
  const branchName = id => branches.find(row => String(row.branchId || row.id) === String(id))?.branchName || branches.find(row => String(row.branchId || row.id) === String(id))?.name || (id ? `Branch ${id}` : '')
  const rows = data[tab].map(row => ({
    ...row,
    branches: data.relatedErrors?.[`rules-${row.id}`] ? 'Unavailable' : [...new Set((row.eligibleBranches || []).map(branchName))].join(', '),
    branch: branchName(row.branchId),
    semesterBatch: [row.semesterId ? academic.semesters?.find(item => String(item.semesterId || item.id) === String(row.semesterId))?.semesterName || `Semester ${row.semesterId}` : '', row.batch].filter(Boolean).join(' / '),
    package: tab === 'offers' ? placementMoney(row.offeredCtc, row.currencyCode || 'INR') : placementMoneyRange(row.ctcMin, row.ctcMax, row.currencyCode || 'INR'),
    employmentTypeLabel: label(row.employmentType),
    totalDrives: ready('drives') ? data.drives.filter(drive => String(drive.companyId) === String(row.companyId)).length : null,
    eligibilityLabel: data.relatedErrors?.[`eligibility-${row.driveId}`] ? 'Unavailable' : row.eligibilityStatus ? label(row.eligibilityStatus) : 'Not evaluated',
    modeVenue: [row.interviewMode && label(row.interviewMode), row.venue || row.meetingUrl].filter(Boolean).join(' · '),
    joiningDate: row.joinedAt || row.expectedJoiningDate,
    placementStatus: row.joinedAt ? 'Joined' : label(row.selectionStatus),
  }))
  const filtered = rows.filter(row => {
    const rowDate = row.driveStartAt || row.scheduledAt || row.offerDate || row.appliedAt
    const searchFields = [row.title, row.driveCode, row.role, row.name, row.company, row.companyName, row.studentName, row.rollNumber, row.applicationNumber, row.industry, row.contactPerson, row.roundName, row.interviewerName, row.venue, row.jobLocation, row.location]
    return (!filters.query || searchFields.some(value => String(value || '').toLowerCase().includes(filters.query.toLowerCase()))) &&
      (!filters.companyId || String(row.companyId) === filters.companyId) && (!filters.driveId || String(row.driveId) === filters.driveId) &&
      (!filters.branchId || String(row.branchId) === filters.branchId || row.eligibleBranches?.some(id => String(id) === filters.branchId)) &&
      (!filters.date || placementLocalInput(rowDate).slice(0, 10) === filters.date) && (!filters.round || row.roundName === filters.round) &&
      (!filters.batch || String(row.batch ?? '') === filters.batch) && (!filters.eligibility || row.eligibilityStatus === filters.eligibility) &&
      (!filters.status || status(tab === 'offers' ? row.offerStatus : row.status) === status(filters.status)) &&
      (!filters.placementStatus || status(row.placementStatus) === status(filters.placementStatus))
  })
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pages)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const changeFilter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }
  const clearFilters = () => { setFilters({ query: '', companyId: '', driveId: '', branchId: '', date: '', round: '', batch: '', eligibility: '', status: '', placementStatus: '' }); setPage(1) }
  const switchTab = next => {
    if (embedded) {
      const embeddedPaths = {
        drives: '/staff-portal/placement-drives',
        companies: '/staff-portal/placement-companies',
        applications: '/staff-portal/placement-applications',
        interviews: '/staff-portal/placement-interviews',
        offers: '/staff-portal/placement-offers',
      }
      if (embeddedPaths[next]) {
        navigate(embeddedPaths[next])
        return
      }
    }
    setTab(next)
    setNotice('')
    clearFilters()
  }
  const newRecord = (type, form = {}) => {
    if (!canCreate) return
    setDialog({ mode: 'edit', type, form })
  }
  const openEdit = (type, row) => {
    if (!canEdit) return
    setDialog({ mode: 'edit', type, old: row, form: row })
  }
  const run = async (action, message) => {
    let result
    const success = await mutate(async () => { result = await action() }, { onError: error => { throw error } })
    if (!success) throw new Error('The data is still loading. Please retry.')
    setNotice(message)
    return result
  }
  const saveRecord = async (type, form, old) => {
    if (!canAction(route, old ? 'edit' : 'create')) throw new Error('You do not have permission to save this record.')
    const result = await run(() => api.savePlacement(type, form, Boolean(old), scope, data), 'Record saved.')
    if (type === 'company' && !old && dialog.returnTo && result?.companyId) {
      setDialog({ ...dialog.returnTo, form: { ...dialog.returnTo.form, companyId: String(result.companyId) } })
    } else setDialog(null)
  }
  const saveDriveStatus = async (row, nextStatus) => {
    if (!canAction(route, 'edit')) throw new Error('You do not have permission to change drive status.')
    await run(() => api.call(`placements/drives/${row.id}/registration-status`, {
      method: 'PATCH', query: { collegeId: scope.collegeId }, body: { status: nextStatus },
    }), 'Drive status updated.')
    setDialog(null)
  }
  const openAction = (operation, row, type = singular[tab]) => setDialog({ mode: 'action', operation, row, type })
  const actionsFor = row => {
    const options = []
    const driveHasUsage = tab === 'drives' && (row.applicantsCount > 0 || data.eligibility.some(item => String(item.driveId) === String(row.id)))
    if (canEdit && (tab === 'companies' || (tab === 'drives' && !driveHasUsage) || (tab === 'applications' && !finalApplication(row)) || (tab === 'interviews' && row.interviewStatus === 'SCHEDULED'))) options.push(['edit', 'Edit'])
    if (tab === 'drives') {
      if (canCreate || canEdit || canDelete) options.push(['rules', 'Eligibility rules'])
      options.push(['applications', 'Student applications'])
      if (canCreate) options.push(['papers', 'Company question papers'])
      if (canEdit && driveTransitions[status(row.driveStatus)]?.length) options.push(['status', 'Update status'])
      if (canDelete && status(row.driveStatus) === 'DRAFT' && !driveHasUsage) options.push(['delete', 'Delete draft'])
    }
    if (tab === 'companies' && canDelete) options.push(['delete', 'Delete company'])
    if (tab === 'applications') {
      if (canEdit && applicationTransitions[status(row.applicationStatus)]?.length && !data.offers.some(offer => String(offer.applicationId) === String(row.applicationId))) options.push(['status', 'Update / shortlist'])
      if (canCreate && ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'IN_PROGRESS', 'ON_HOLD'].includes(status(row.applicationStatus))) options.push(['schedule', 'Schedule interview'])
      if (canEdit && !finalApplication(row)) options.push(['selection', 'Selection decision'])
    }
    if (tab === 'interviews' && canEdit) {
      if (['SCHEDULED', 'COMPLETED'].includes(row.interviewStatus)) options.push(['result', 'Record result'])
      if (row.interviewStatus === 'SCHEDULED') options.push(['status', 'Cancel / no-show'])
    }
    if (tab === 'offers' && canEdit && row.selectionStatus === 'SELECTED' && !row.joinedAt) {
      if (offerTransitions[row.offerStatus]?.length) options.push(['offer', 'Manage offer'])
      if (row.offerStatus === 'ACCEPTED') options.push(['join', 'Record joining'])
    }
    return options
  }
  const chooseAction = (action, row) => {
    const type = singular[tab]
    if (action === 'edit') return openEdit(type, row)
    if (action === 'rules' || action === 'evaluate') return setDialog({ mode: action, row })
    if (action === 'papers') return setDialog({ mode: 'papers', row })
    if (action === 'applications') {
      if (embedded) {
        navigate('/staff-portal/placement-applications')
        return
      }
      setTab('applications'); clearFilters(); changeFilter('driveId', String(row.id)); return
    }
    if (action === 'schedule') return newRecord('interview', { applicationId: row.id })
    openAction(action, row, type)
  }
  const count = (resource, value) => ready(resource) ? value : '—'
  const selectedStudents = new Set(data.offers.filter(row => row.selectionStatus === 'SELECTED' && !['DECLINED', 'EXPIRED', 'REVOKED'].includes(status(row.offerStatus))).map(row => String(row.studentId)))
  const exportColumns = headings[tab].map(([key, title]) => ({ key, label: title }))
  const exportRows = filtered.map(row => ({ ...row,
    driveStartAt: placementDateLabel(row.driveStartAt), scheduledAt: placementDateLabel(row.scheduledAt),
    offerDate: placementDateLabel(row.offerDate), joiningDate: placementDateLabel(row.joiningDate),
  }))
  const shortlistableIds = tab === 'applications' && canEdit
    ? visible.filter(row => ['APPLIED', 'UNDER_REVIEW'].includes(status(row.applicationStatus))).map(row => String(row.id))
    : []
  const toggleAppId = id => setSelectedAppIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const bulkShortlist = async () => {
    const targets = data.applications.filter(row => selectedAppIds.includes(String(row.id)) && ['APPLIED', 'UNDER_REVIEW'].includes(status(row.applicationStatus)))
    if (!targets.length) return
    await run(async () => {
      for (const app of targets) {
        const currentStatus = status(app.applicationStatus)
        if (currentStatus === 'APPLIED') {
          await api.call(`placements/applications/${app.id}/status`, { method: 'PATCH', query: { collegeId: scope.collegeId }, body: { status: 'UNDER_REVIEW', reason: null } })
        }
        await api.call(`placements/applications/${app.id}/status`, { method: 'PATCH', query: { collegeId: scope.collegeId }, body: { status: 'SHORTLISTED', reason: null } })
      }
      setSelectedAppIds([])
    }, `Shortlisted ${targets.length} application(s).`)
  }
  const [, viewTitle, ViewIcon] = tabs.find(([key]) => key === tab)
  const embeddedAction = canCreate && (
    tab === 'drives' ? (
      <button className="placement-primary" disabled={!ready('companies') || !academicYearId} title={!academicYearId ? 'Select an active academic year first.' : !ready('companies') ? 'Add or load partner companies first.' : !data.companies.length ? 'Add at least one company before creating a drive.' : undefined} onClick={() => newRecord('drive')}><FiPlus aria-hidden="true" /> New Drive</button>
    ) : (
      <button className="placement-primary" disabled={!ready(tab) || (!ready('applications') && ['interviews', 'offers'].includes(tab))} title={!ready(tab) ? 'Records are still loading or unavailable.' : (!ready('applications') && ['interviews', 'offers'].includes(tab)) ? 'Applications must load before scheduling interviews or recording selections.' : undefined} onClick={() => newRecord(singular[tab])}><FiPlus aria-hidden="true" />{({ companies: 'Add Company', applications: 'Add Application', interviews: 'Schedule Interview', offers: 'Record Selection' })[tab]}</button>
    )
  )
  const embeddedMeta = {
    drives: {
      title: 'Recruitment Drives',
      subtitle: 'Create campus recruitment drives, publish them, and open student registration.',
    },
    companies: {
      title: 'Partner Companies',
      subtitle: 'Manage recruiting partner organizations, HR contacts, and active hiring status.',
    },
    applications: {
      title: 'Student Applications',
      subtitle: 'Review student applications, verify eligibility, and shortlist candidates for interviews.',
    },
    interviews: {
      title: 'Interview Schedule',
      subtitle: 'Schedule Aptitude, Technical, and HR rounds and record candidate interview outcomes.',
    },
    offers: {
      title: 'Offers & Selections',
      subtitle: 'Record and track company offer letters, student acceptances, and confirm final joining.',
    },
  }[tab]
  const content = (
    <div className="campus-service campus-service--placement placement-workspace">
      {embedded ? (
        <div className="sl-head" style={{ marginBottom: '0.9rem' }}>
          <div className="sl-heading-copy">
            <p className="sl-eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p>
            <h1>{embeddedMeta.title}</h1>
            <p className="sl-sub">{embeddedMeta.subtitle}</p>
          </div>
          {embeddedAction && <div className="sl-head-actions">{embeddedAction}</div>}
        </div>
      ) : (
        <CampusServiceHeader title="Training & Placements" icon={FiBriefcase} metrics={[
            ['Active drives', count('drives', data.drives.filter(row => ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'].includes(status(row.driveStatus))).length), FiBriefcase],
            ['Partner companies', count('companies', data.companies.length), FiLayers],
            ['Student applications', count('applications', data.applications.length), FiFileText],
            ['Students selected', count('offers', selectedStudents.size), FiUsers],
          ]}
          actions={canCreate && <>
            <button className={tab === 'drives' ? 'placement-primary' : undefined} disabled={!ready('companies') || !academicYearId} title={!academicYearId ? 'Select an active academic year first.' : !ready('companies') ? 'Add or load partner companies first.' : !data.companies.length ? 'Add at least one company before creating a drive.' : undefined} onClick={() => newRecord('drive')}><FiPlus aria-hidden="true" /> New Drive</button>
            {tab !== 'drives' && <button className="placement-primary" disabled={!ready(tab) || (!ready('applications') && ['interviews', 'offers'].includes(tab))} title={!ready(tab) ? 'Records are still loading or unavailable.' : (!ready('applications') && ['interviews', 'offers'].includes(tab)) ? 'Applications must load before scheduling interviews or recording selections.' : undefined} onClick={() => newRecord(singular[tab])}><FiPlus aria-hidden="true" />{({ companies: 'Add Company', applications: 'Add Application', interviews: 'Schedule Interview', offers: 'Record Selection' })[tab]}</button>}
          </>} />
      )}
      <ScopedModuleNotice state={state} data={data} resource={tab} onRetry={reload} showRelated={false} />
      {notice && <p className="placement-notice" role="status">{notice}</p>}
      {!embedded && <CampusServiceViews label="Placement views" views={tabs} current={tab} onChange={switchTab} />}
      {tab === 'offers' && ready('offers') && data.offers.length > 0 && (() => {
        const activeOffers = data.offers.filter(row => row.selectionStatus === 'SELECTED' && !['DECLINED', 'EXPIRED', 'REVOKED'].includes(status(row.offerStatus)))
        const ctcs = activeOffers.map(row => Number(row.offeredCtc)).filter(value => Number.isFinite(value) && value > 0)
        const highestCtc = ctcs.length ? Math.max(...ctcs) : null
        const avgCtc = ctcs.length ? ctcs.reduce((sum, val) => sum + val, 0) / ctcs.length : null
        const acceptedCount = activeOffers.filter(row => status(row.offerStatus) === 'ACCEPTED').length
        const joinedCount = activeOffers.filter(row => Boolean(row.joinedAt)).length
        return (
          <div className="placement-offer-metrics" aria-label="Placement offer summary">
            <div><small>Highest Package</small><strong>{highestCtc ? placementMoney(highestCtc) : '—'}</strong>{highestCtc && <span>{placementLpaHint(highestCtc)}</span>}</div>
            <div><small>Average Package</small><strong>{avgCtc ? placementMoney(avgCtc) : '—'}</strong>{avgCtc && <span>{placementLpaHint(avgCtc)}</span>}</div>
            <div><small>Offers Accepted</small><strong>{acceptedCount}</strong><span>of {activeOffers.length} active selections</span>{activeOffers.length > 0 && <meter min={0} max={activeOffers.length} value={acceptedCount} aria-label="Offers accepted out of active selections" />}</div>
            <div><small>Confirmed Joined</small><strong>{joinedCount}</strong><span>of {activeOffers.length} active selections</span>{activeOffers.length > 0 && <meter min={0} max={activeOffers.length} value={joinedCount} aria-label="Confirmed joins out of active selections" />}</div>
          </div>
        )
      })()}
      {canCreate && ready('companies') && !data.companies.length && tab === 'drives' && rows.length > 0 && (
        <div className="placement-prereq-banner" role="note">
          <span><strong>Start here:</strong> Add at least one recruiting company first, then create and publish a drive before opening student registration.</span>
          <button type="button" onClick={() => newRecord('company')}><FiPlus /> Add First Company</button>
        </div>
      )}
      <section className="placement-panel" aria-label={viewTitle}>
        <FilterPanel className="placement-filters" active={Object.entries(filters).some(([key, value]) => key !== 'query' && Boolean(value))} activeCount={Object.entries(filters).filter(([key, value]) => key !== 'query' && Boolean(value)).length} onClear={clearFilters}
          search={<label className="placement-search"><FiSearch aria-hidden="true" /><input aria-label="Search placement records" placeholder={({
            drives: 'Search drive title, role, company or venue',
            companies: 'Search company name, industry or contact person',
            applications: 'Search student, roll number, role or company',
            interviews: 'Search student, round, interviewer, role or company',
            offers: 'Search student, offered role, company or location',
          })[tab]} value={filters.query} onChange={event => changeFilter('query', event.target.value)} /></label>}
          leadingActions={tab === 'companies' ? (
            <div className="placement-status-pills" role="group" aria-label="Filter companies by status">
              {[['', 'All'], ['Active', 'Active'], ['Inactive', 'Inactive']].map(([value, title]) => (
                <button key={title} type="button" aria-pressed={filters.status === value} onClick={() => changeFilter('status', value)}>
                  {title}
                </button>
              ))}
            </div>
          ) : null}
          hideClear={tab === 'companies'}
          filters={tab === 'companies' ? null : <>
            <FilterSelect name="Company" value={filters.companyId} options={data.companies.map(row => ({ value: row.id, label: row.name }))} onChange={value => changeFilter('companyId', value)} />
            {tab === 'applications' && <FilterSelect name="Drive" value={filters.driveId} options={data.drives.map(row => ({ value: row.id, label: `${row.title} · ${row.role} (${row.company || row.companyId})` }))} onChange={value => changeFilter('driveId', value)} />}
            {['drives', 'applications'].includes(tab) && <FilterSelect name="Branch" value={filters.branchId} options={branchOptions} onChange={value => changeFilter('branchId', value)} />}
            {['drives', 'interviews'].includes(tab) && <label>Date<input type="date" value={filters.date} onChange={event => changeFilter('date', event.target.value)} /></label>}
            {tab === 'applications' && <FilterSelect name="Eligibility" value={filters.eligibility} options={['ELIGIBLE', 'NOT_ELIGIBLE', 'PENDING']} onChange={value => changeFilter('eligibility', value)} />}
            {tab === 'interviews' && <FilterSelect name="Round" value={filters.round} options={[...new Set(rows.map(row => row.roundName).filter(Boolean))].map(r => ({ value: r, label: r }))} onChange={value => changeFilter('round', value)} />}
            {tab === 'offers' && <FilterSelect name="Batch" value={filters.batch} options={[...new Set(rows.map(row => row.batch).filter(value => value != null && String(value).trim() !== '').map(String))]} onChange={value => changeFilter('batch', value)} />}
            <FilterSelect name={tab === 'offers' ? 'Offer Status' : 'Status'} value={filters.status} options={[...new Set([...(({
              drives: ['Draft', 'Published', 'Registration Open', 'Registration Closed', 'Ongoing', 'Completed', 'Cancelled'],
              applications: ['Applied', 'Under Review', 'Shortlisted', 'Interview Scheduled', 'In Progress', 'On Hold', 'Selected', 'Rejected', 'Withdrawn'],
              interviews: ['Scheduled', 'Completed', 'Cancelled', 'No Show'],
              offers: ['NOT_ISSUED', 'ISSUED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED'],
            })[tab] || []), ...rows.map(row => tab === 'offers' ? row.offerStatus : row.status).filter(Boolean)])]} onChange={value => changeFilter('status', value)} />
            {tab === 'offers' && <FilterSelect name="Placement Status" value={filters.placementStatus} options={[...new Set(['Selected', 'Joined', 'On Hold', 'Rejected', ...rows.map(row => row.placementStatus).filter(Boolean)])]} onChange={value => changeFilter('placementStatus', value)} />}
          </>}
          actions={<>{tab === 'applications' && canEdit && selectedAppIds.length > 0 && <button type="button" className="placement-primary" disabled={state.saving} onClick={bulkShortlist}><FiCheck aria-hidden="true" /> Shortlist Selected ({selectedAppIds.length})</button>}{canAction(route, 'export') && <ExportMenu rows={ready(tab) ? exportRows : []} columns={exportColumns} title={viewTitle} filename={`placements-${tab}`} />}</>} />
        {ready(tab) && visible.length > 0 && <div className="placement-table-scroll campus-service-scroll" role="region" aria-label={`${viewTitle} table`} tabIndex={0}><table className="placement-table campus-service-table">
          <thead><tr>{tab === 'applications' && canEdit && shortlistableIds.length > 0 && <th scope="col"><input type="checkbox" aria-label="Select all shortlistable applications" checked={shortlistableIds.every(id => selectedAppIds.includes(id))} onChange={() => setSelectedAppIds(current => shortlistableIds.every(id => current.includes(id)) ? current.filter(id => !shortlistableIds.includes(id)) : [...new Set([...current, ...shortlistableIds])])} /></th>}{headings[tab].map(([key, title]) => <th key={key} scope="col">{title}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{ready(tab) && visible.map(row => {
            const driveReadyNote = tab === 'drives'
              ? status(row.driveStatus) === 'DRAFT'
                ? 'Ready to publish'
                : status(row.driveStatus) === 'PUBLISHED' ? 'Open registration next' : ''
              : ''
            const rowActions = actionsFor(row)
            const hasMoreActions = rowActions.length > 0
            const isFinalApplication = tab === 'applications' && finalApplication(row)
            const applicationDecision = label(row.applicationStatus || row.status)
            const canBulkShortlist = tab === 'applications' && canEdit && ['APPLIED', 'UNDER_REVIEW'].includes(status(row.applicationStatus))
            return <tr key={row.id}>
            {tab === 'applications' && canEdit && shortlistableIds.length > 0 && <td>{canBulkShortlist ? <input type="checkbox" aria-label={`Select ${row.studentName || row.id}`} checked={selectedAppIds.includes(String(row.id))} onChange={() => toggleAppId(String(row.id))} /> : null}</td>}
            {headings[tab].map(([key]) => <td key={key}>{
              key === 'title' ? <><strong>{row.title}</strong>{row.role && row.role !== row.title && <small>{row.role}</small>}</>
              : ['name', 'studentName'].includes(key) ? <strong>{clean(row[key])}</strong>
              : ['driveStartAt', 'scheduledAt', 'offerDate', 'joiningDate'].includes(key) ? <>{key === 'joiningDate' && !row.joinedAt && row.expectedJoiningDate ? placementDateOnlyLabel(row.expectedJoiningDate) : placementDateLabel(row[key])}{key === 'joiningDate' && !row.joinedAt && row.expectedJoiningDate && <small>Expected</small>}</>
              : key === 'package' ? <>{clean(row[key])}{placementLpaHint(tab === 'offers' ? row.offeredCtc : row.ctcMax ?? row.ctcMin, row.currencyCode || 'INR') && <small className="placement-subhint">{placementLpaHint(tab === 'offers' ? row.offeredCtc : row.ctcMax ?? row.ctcMin, row.currencyCode || 'INR')}</small>}</>
              : key === 'totalDrives' && Number(row.totalDrives) > 0 ? <button type="button" className="placement-link-pill" onClick={() => { switchTab('drives'); changeFilter('companyId', row.id) }}>{row.totalDrives} {Number(row.totalDrives) === 1 ? 'drive' : 'drives'}</button>
              : ['status', 'eligibilityLabel', 'placementStatus'].includes(key) ? <><span className={`placement-badge tone-${(() => { const code = status(key === 'eligibilityLabel' ? row.eligibilityStatus || row.eligibilityLabel : key === 'placementStatus' ? (row.joinedAt ? 'JOINED' : row.selectionStatus) : row[key]); return ['ELIGIBLE', 'PASSED', 'SELECTED', 'ACCEPTED', 'JOINED', 'COMPLETED', 'ACTIVE'].includes(code) ? 'success' : ['REGISTRATION_OPEN', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'IN_PROGRESS', 'ISSUED', 'SCHEDULED', 'PUBLISHED'].includes(code) ? 'open' : ['NOT_ELIGIBLE', 'FAILED', 'REJECTED', 'WITHDRAWN', 'DECLINED', 'EXPIRED', 'REVOKED', 'CANCELLED', 'NO_SHOW'].includes(code) ? 'danger' : 'neutral' })()}`}>{label(row[key])}</span>{key === 'status' && driveReadyNote && <small className="placement-subhint">{driveReadyNote}</small>}</>
              : key === 'offerStatus' ? <span className={`placement-badge tone-${(() => { const code = status(row[key]); return ['ACCEPTED'].includes(code) ? 'success' : ['ISSUED'].includes(code) ? 'open' : ['DECLINED', 'EXPIRED', 'REVOKED'].includes(code) ? 'danger' : 'neutral' })()}`}>{label(row[key])}</span>
              : clean(row[key])
            }</td>)}
            <td><div className="placement-row-actions"><button type="button" onClick={() => setDialog({ mode: 'view', type: singular[tab], row })} aria-label={`View ${row.title || row.name || row.studentName || row.id}`} title="View"><FiEye aria-hidden="true" /></button>
              {hasMoreActions ? <select className="campus-action-select" aria-label={`More actions for ${row.title || row.name || row.studentName || row.id}`} value="" onChange={event => chooseAction(event.target.value, row)}><option value="">More actions</option>{rowActions.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select> : isFinalApplication && <span className={`placement-selected-action${status(row.applicationStatus || row.status) === 'SELECTED' ? '' : ' is-other-decision'}`} role="status">{status(row.applicationStatus || row.status) === 'SELECTED' && <FiCheck aria-hidden="true" />}{applicationDecision}</span>}
            </div></td>
          </tr>
          })}</tbody>
        </table></div>}
        {(!ready(tab) || !filtered.length) && <CampusServiceEmpty icon={ViewIcon} role={data.resourceErrors?.[tab]?.status === 403 ? 'alert' : 'status'}
          title={state.waitingForContext ? 'Select a college to load placements.' : state.loading ? 'Loading placement records…' : !ready(tab) ? data.resourceErrors?.[tab]?.status === 403 ? 'You do not have access to these records.' : 'Unable to load records. Please retry.' : rows.length ? 'No records match the selected filters.' : `No ${viewTitle.toLowerCase()} yet`}>
          {ready(tab) && !rows.length && <p>{emptyCopy[tab]}</p>}
          {ready(tab) && rows.length > 0 && !filtered.length && <button type="button" onClick={clearFilters}>Reset Filters</button>}
          {ready(tab) && !rows.length && canCreate && (
            tab === 'applications' && !data.drives.length ? (
              <button type="button" onClick={() => switchTab('drives')}>Go to Recruitment Drives</button>
            ) : ['interviews', 'offers'].includes(tab) && !data.applications.length ? (
              <button type="button" onClick={() => switchTab('applications')}>Go to Applications</button>
            ) : !embedded ? (
              <button type="button" className="placement-primary" disabled={tab === 'drives' ? (!ready('companies') || !academicYearId) : !ready(tab)} onClick={() => newRecord(tab === 'drives' && !data.companies.length ? 'company' : singular[tab])}>
                <FiPlus aria-hidden="true" />{tab === 'drives' && !data.companies.length ? 'Register First Company' : ({ drives: 'Create First Drive', companies: 'Register Company', applications: 'Submit First Application', interviews: 'Schedule First Interview', offers: 'Record First Selection' })[tab]}
              </button>
            ) : null
          )}
          {!ready(tab) && !state.loading && !state.waitingForContext && <button onClick={() => reload().catch(() => {})}>Retry</button>}
        </CampusServiceEmpty>}
        {ready(tab) && filtered.length > 0 && <footer className="placement-pagination">
          <span>{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} records</span>
          <label>Rows per page<select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1) }}>{[10, 25, 50].map(value => <option key={value}>{value}</option>)}</select></label>
          <TablePagination page={currentPage} totalPages={pages} onPageChange={setPage} />
        </footer>}
      </section>
      {dialog?.mode === 'edit' && <PlacementEditor key={`${dialog.type}:${dialog.old?.id || 'new'}`} dialog={dialog} data={data} academic={academic} busy={state.saving} onSave={saveRecord} onSaveStatus={saveDriveStatus} onRetry={() => reload().catch(() => {})}
        onAddCompany={canCreate && dialog.type === 'drive' ? form => setDialog({ mode: 'edit', type: 'company', form: {}, returnTo: { ...dialog, form, localDates: true } }) : undefined}
        onClose={() => setDialog(dialog.returnTo || null)} />}
      {dialog?.mode === 'view' && <PlacementDetails dialog={dialog} data={data} scope={scope} canEdit={canEdit} onEdit={() => openEdit(dialog.type, dialog.row)} onClose={() => setDialog(null)} />}
      {dialog?.mode === 'rules' && <EligibilityRules drive={dialog.row} data={data} branches={academic.branches || []} scope={scope} run={run} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} busy={state.saving} onClose={() => setDialog(null)} />}
      {dialog?.mode === 'evaluate' && <EligibilityReview drive={dialog.row} data={data} scope={scope} run={run} canEdit={canEdit} busy={state.saving} onClose={() => setDialog(null)} />}
      {dialog?.mode === 'action' && <PlacementAction dialog={dialog} data={data} scope={scope} run={run} allowed={dialog.operation === 'delete' ? canDelete : canEdit} busy={state.saving} onClose={() => setDialog(null)} />}
      {dialog?.mode === 'papers' && <DrivePapersDialog drive={dialog.row} canUpload={canCreate} onClose={() => setDialog(null)} />}
    </div>
  )
  return embedded ? content : <DashboardLayout>{content}</DashboardLayout>
}

function DrivePapersDialog({ drive, canUpload, onClose }) {
  const driveId = drive.id ?? drive.driveId
  const [papers, setPapers] = useState([])
  const [title, setTitle] = useState('')
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const url = `${API_BASE_URL}/api/v1/placement-drive-papers/drives/${encodeURIComponent(driveId)}`
  const describePaperError = reason => reason?.status === 404
    ? API_BASE_URL && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(API_BASE_URL)
      ? 'The configured hosted backend does not have the question-paper API yet. Deploy the latest backend to that service, then apply the placement-paper database migration.'
      : 'The local question-paper API is missing. Restart the backend with the latest placement-paper changes, then apply the database migration.'
    : reason?.status >= 500
      ? 'Question-paper storage is not ready. Apply the placement-paper database migration and restart the backend.'
      : reason?.message || 'Question papers could not be loaded.'
  const load = async () => {
    setLoading(true)
    try {
      const response = await authenticatedRequest(url)
      const rows = response?.data ?? response
      setPapers(Array.isArray(rows) ? rows : [])
      setError('')
    } catch (reason) { setError(describePaperError(reason)) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [url])
  const upload = async event => {
    event.preventDefault()
    if (!file || !title.trim()) return
    const form = event.currentTarget
    setBusy(true); setError(''); setNotice('')
    const body = new FormData()
    body.append('title', title.trim())
    body.append('file', file)
    try {
      await authenticatedRequest(url, { method: 'POST', body })
      setTitle(''); setFile(null); form.reset()
      setNotice('Question paper uploaded for this drive.')
      await load()
    } catch (reason) { setError(describePaperError(reason)) }
    finally { setBusy(false) }
  }
  const download = async paper => {
    setError('')
    try {
      // The API returns PlacementTrainingResourceDto, whose identifier is
      // resourceId (paperId was used by the older drive-paper response).
      const paperId = paper.resourceId ?? paper.paperId ?? paper.id
      if (!paperId) throw new Error('This question paper is missing its file ID. Refresh the list and try again.')
      const result = await blobRequest(`${API_BASE_URL}/api/v1/placement-drive-papers/${encodeURIComponent(paperId)}/download`)
      const objectUrl = URL.createObjectURL(result.blob)
      const link = document.createElement('a')
      link.href = objectUrl; link.download = paper.fileName || paper.title || 'question-paper.pdf'
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (reason) {
      setError(reason?.status === 404
        ? reason?.message || 'This question-paper file could not be found. Refresh the paper list and try again.'
        : describePaperError(reason))
    }
  }
  return <ViewDialog title="Company question papers" subtitle={`${drive.title || drive.driveName || 'Placement drive'} · ${drive.company || ''}`} icon={FiFileText} onClose={onClose} hideFooter showExport={false} className="placement-dialog">
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {canUpload && <form className="placement-form" onSubmit={upload}>
      <fieldset>
        <label>Paper title<input required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. TCS aptitude practice paper" /></label>
        <label>PDF file<input required type="file" accept="application/pdf,.pdf" onChange={event => setFile(event.target.files?.[0] || null)} /></label>
      </fieldset>
      <div className="placement-paper-actions">
        <button className="placement-primary" type="submit" disabled={busy || !file || !title.trim()}><FiUpload />{busy ? 'Uploading…' : 'Upload PDF'}</button>
      </div>
    </form>}
    <section aria-label="Uploaded company papers">
      <h3>Uploaded papers</h3>
      {loading ? <p>Loading papers…</p> : papers.length ? papers.map((paper, index) => <article key={paper.resourceId ?? paper.paperId ?? paper.id ?? `${paper.title}-${index}`} className="placement-paper-row"><div><strong>{paper.title}</strong><small>{paper.fileName} · {Math.max(1, Math.round(Number(paper.fileSize ?? paper.fileSizeBytes ?? 0) / 1024))} KB</small></div><button type="button" onClick={() => download(paper)}><FiDownload /> Download</button></article>) : <p>No question papers uploaded for this drive yet.</p>}
    </section>
  </ViewDialog>
}

function formatBranchOptions(branches = [], courses = []) {
  const counts = branches.reduce((acc, row) => {
    const key = String(row.branchName || row.name || '').trim().toLowerCase()
    if (key) acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  return branches.map(row => {
    const name = String(row.branchName || row.name || '').trim()
    const key = name.toLowerCase()
    let labelText = name
    if (key && counts[key] > 1 && row.courseId) {
      const course = courses.find(c => String(c.courseId || c.id) === String(row.courseId))
      const tag = course?.courseCode || course?.courseName || course?.name
      if (tag) labelText = `${name} (${tag})`
    }
    return { value: String(row.branchId || row.id), label: labelText }
  })
}

function FilterSelect({ name, value, options, onChange }) {
  return <label>{name}<select value={value} onChange={event => onChange(event.target.value)}><option value="">All</option>{options.map(item => <option key={item.value ?? item} value={item.value ?? item}>{item.label ?? label(item)}</option>)}</select></label>
}

function PlacementForm({ title, busy, onClose, onSubmit, children, submitLabel = 'Save', footer = null }) {
  const lock = useRef(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const formId = 'placement-mutation-form'
  const submit = async event => {
    event.preventDefault()
    if (lock.current) return
    lock.current = true; setPending(true); setError('')
    try { await onSubmit() } catch (failure) { setError(failure.message || 'Unable to save. Please retry.') }
    finally { lock.current = false; setPending(false) }
  }
  const saving = busy || pending
  return <ViewDialog title={title} icon={FiBriefcase} maxWidth="820px" className="placement-dialog" showExport={false} busy={saving} onClose={onClose}
    footerContent={<><button disabled={saving} onClick={onClose}>Cancel</button>{footer}<button className="placement-primary" type="submit" form={formId} disabled={saving}>{saving ? 'Saving…' : submitLabel}</button></>}>
    <form id={formId} className="placement-form" onSubmit={submit}><fieldset disabled={saving}>{children}</fieldset>{error && <p className="placement-error" role="alert">{error}</p>}</form>
  </ViewDialog>
}

function Field({ name, title, form, setForm, errors = {}, hint = '', presets = null, fallbackDate = '', type = 'text', ...props }) {
  const id = `placement-field-${name}`
  const describedBy = [hint && !errors[name] ? `${id}-hint` : '', errors[name] ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
  return <div className="placement-field"><label htmlFor={id}>{title}<input {...props} id={id} type={type} value={form[name] ?? ''} onWheel={type === 'number' ? event => event.currentTarget.blur() : undefined} onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))} aria-invalid={Boolean(errors[name])} aria-describedby={describedBy} /></label>{Array.isArray(presets) && presets.length > 0 && <div className="placement-time-chips">{presets.map(item => <button key={item.label} type="button" className="placement-time-chip" onClick={() => setForm(current => ({ ...current, [name]: applyTimePreset(current[name], item.time, item.baseDate ?? fallbackDate, item.days ?? 0) }))}>{item.label}</button>)}</div>}{hint && !errors[name] && <small id={`${id}-hint`} className="placement-inline-hint">{hint}</small>}{errors[name] && <small id={`${id}-error`} className="placement-error" role="alert">{errors[name]}</small>}</div>
}

function Choice({ name, title, form, setForm, options, errors = {}, disabled, required, searchable = false, hideSearch = false, hidePlaceholder = false }) {
  return <div className="placement-field"><label>{title}<ProjectSelect forceCustom={searchable} hideSearch={hideSearch} hidePlaceholder={hidePlaceholder} placeholder={hidePlaceholder ? `Select ${title.replace(' *', '').toLowerCase()}` : undefined} aria-label={title} required={required} disabled={disabled} value={form[name] ?? ''} onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))}>
    {!hidePlaceholder && <option value="">Select {title.replace(' *', '').toLowerCase()}</option>}{options.map(item => <option key={item.value ?? item} value={item.value ?? item}>{item.label ?? label(item)}</option>)}
  </ProjectSelect></label>{errors[name] && <small className="placement-error" role="alert">{errors[name]}</small>}</div>
}

function PlacementEditor({ dialog, data, academic, busy, onSave, onSaveStatus, onClose, onAddCompany, onRetry }) {
  const { type, old } = dialog
  const activeCompanies = data.companies.filter(row => row.status !== 'Inactive')
  const [statusError, setStatusError] = useState('')
  const [form, setForm] = useState(() => {
    const row = dialog.form
    const initApp = type === 'interview' && !old && row.applicationId ? data.applications.find(item => String(item.id) === String(row.applicationId)) : null
    const initDrive = initApp ? data.drives.find(item => String(item.id) === String(initApp.driveId)) : null
    const initRounds = initApp ? data.interviews.filter(item => String(item.applicationId) === String(initApp.id)).map(item => Number(item.roundNumber) || 0) : []
    return { ...row,
      companyId: type === 'drive' && !old && !row.companyId && activeCompanies.length === 1 ? String(activeCompanies[0].id) : row.companyId,
      employmentType: type === 'drive' && !old ? (row.employmentType || 'FULL_TIME') : row.employmentType,
      driveType: type === 'drive' && !old ? (row.driveType || 'ON_CAMPUS') : row.driveType,
      currencyCode: type === 'drive' && !old ? (row.currencyCode || 'INR') : row.currencyCode,
      driveStatus: type === 'drive' ? status(row.driveStatus || 'DRAFT') : row.driveStatus,
      registrationStatus: type === 'drive' ? status(row.registrationStatus || 'REGISTRATION_CLOSED') : row.registrationStatus,
      status: type === 'company' && !old ? (row.status || 'Active') : row.status,
      selectionStatus: type === 'offer' && !old ? (row.selectionStatus || 'SELECTED') : row.selectionStatus,
      roundNumber: type === 'interview' && !old && !row.roundNumber && initApp ? String((initRounds.length ? Math.max(...initRounds) : 0) + 1) : row.roundNumber,
      venue: type === 'interview' && !old && !row.venue && initDrive?.venue ? initDrive.venue : row.venue,
      driveStartAt: dialog.localDates ? row.driveStartAt : placementLocalInput(row.driveStartAt), driveEndAt: dialog.localDates ? row.driveEndAt : placementLocalInput(row.driveEndAt),
      applicationOpenAt: dialog.localDates ? row.applicationOpenAt : placementLocalInput(row.applicationOpenAt), applicationCloseAt: dialog.localDates ? row.applicationCloseAt : placementLocalInput(row.applicationCloseAt),
      scheduledAt: placementLocalInput(row.scheduledAt), expectedJoiningDate: row.expectedJoiningDate ? String(row.expectedJoiningDate).slice(0, 10) : '',
      roundName: row.roundName || '', interviewRoundType: row.roundType || '',
    }
  })
  const [errors, setErrors] = useState({})
  const setSmartForm = updater => setForm(current => {
    const next = typeof updater === 'function' ? updater(current) : updater
    if (!old && type === 'interview' && next.applicationId && next.applicationId !== current.applicationId) {
      const app = data.applications.find(item => String(item.id) === String(next.applicationId))
      const appDrive = data.drives.find(item => String(item.id) === String(app?.driveId))
      const existingRounds = data.interviews.filter(item => String(item.applicationId) === String(next.applicationId)).map(item => Number(item.roundNumber) || 0)
      if (!next.roundNumber) next.roundNumber = String((existingRounds.length ? Math.max(...existingRounds) : 0) + 1)
      if (!next.venue && appDrive?.venue) next.venue = appDrive.venue
    }
    if (!old && type === 'offer' && next.applicationId && next.applicationId !== current.applicationId) {
      const app = data.applications.find(item => String(item.id) === String(next.applicationId))
      const appDrive = data.drives.find(item => String(item.id) === String(app?.driveId))
      if (!next.role && (app?.role || appDrive?.role)) next.role = app?.role || appDrive?.role
      if ((next.offeredCtc === undefined || next.offeredCtc === '') && (appDrive?.ctcMax != null || appDrive?.ctcMin != null)) next.offeredCtc = String(appDrive.ctcMax ?? appDrive.ctcMin)
      if ((next.monthlyStipend === undefined || next.monthlyStipend === '') && appDrive?.monthlyStipend != null) next.monthlyStipend = String(appDrive.monthlyStipend)
      if (!next.location && appDrive?.jobLocation) next.location = appDrive.jobLocation
    }
    return next
  })
  const field = (name, title, props = {}) => <Field {...props} name={name} title={title} form={form} setForm={setSmartForm} errors={errors} />
  const choice = (name, title, options, props = {}) => <Choice {...props} name={name} title={title} options={options} form={form} setForm={setSmartForm} errors={errors} />
  const driveStatusOptions = ['REGISTRATION_CLOSED', 'REGISTRATION_OPEN']
  const applyDriveStatus = async () => {
    setStatusError('')
    try { await onSaveStatus(old, form.registrationStatus) }
    catch (error) { setStatusError(error?.message || 'Could not update the registration status.') }
  }
  const selectedApplication = data.applications.find(row => String(row.id) === String(form.applicationId))
  const interviewDrive = data.drives.find(row => String(row.id) === String(selectedApplication?.driveId))
  const student = data.students.find(row => String(row.studentId || row.id) === String(form.studentId))
  const drive = data.drives.find(row => String(row.id) === String(form.driveId))
  const branch = academic.branches?.find(row => String(row.branchId || row.id) === String(student?.branchId))
  const semesterId = student?.semesterId || student?.currentSemesterId
  const semester = academic.semesters?.find(row => String(row.semesterId || row.id) === String(semesterId))
  const submit = async () => {
    const found = validatePlacementForm(type, form, data, Boolean(old))
    if (!old && type === 'application' && !form.resumeFile) found.resumeFile = 'Attach the student resume file.'
    if (!old && type === 'application' && drive?.applicationCloseAt && Date.now() > new Date(drive.applicationCloseAt).getTime() && !String(form.remarks || '').trim()) found.remarks = 'Explain why this application is being entered after registration closed.'
    const course = String(student?.courseName || student?.course || '').replace(/[^a-z0-9]/gi, '').toUpperCase()
    if (!old && type === 'application' && student && !course.startsWith('BTECH')) found.studentId = 'Only B.Tech students can apply.'
    setErrors(found)
    if (Object.keys(found).length) throw new Error(Object.values(found)[0])
    const payload = { ...form }
    const dates = type === 'drive' ? ['driveStartAt', 'driveEndAt', 'applicationOpenAt', 'applicationCloseAt'] : type === 'interview' ? ['scheduledAt'] : []
    dates.forEach(key => { payload[key] = placementUtc(form[key]) })
    if (type === 'offer') payload.expectedJoiningDate = form.expectedJoiningDate || null
    await onSave(type, payload, old)
  }
  const title = `${old ? 'Edit' : type === 'offer' ? 'Record' : type === 'drive' ? 'New' : 'Add'} ${({ company: 'Company', drive: 'Recruitment Drive', application: 'Student Application', interview: 'Interview', offer: 'Selection Decision' })[type]}`
  return <PlacementForm title={title} busy={busy} onClose={onClose} onSubmit={submit} submitLabel={old ? 'Save Changes' : type === 'drive' ? 'Create Drive' : 'Save'}>
    {type === 'company' && <>
      {field('name', 'Company Name *', { required: true, minLength: 2, maxLength: 100, hint: '2–100 characters. Company names must be unique.' })}
      {choice('industry', 'Industry *', companyIndustries, { required: true })}
      {field('contactPerson', 'Contact Person *', { required: true, maxLength: 100, pattern: '[\\p{L} .]+', hint: 'Letters, spaces, and dots only.' })}
      {field('contactEmail', 'Email *', { type: 'email', required: true, maxLength: 150 })}
      {field('contactPhone', 'Phone *', { type: 'tel', required: true, maxLength: 30, hint: '10-digit Indian mobile, landline, or country code.' })}
      {field('website', 'Company Website *', { type: 'url', required: true, maxLength: 500, hint: 'Enter the company website.' })}
      {field('hq', 'Address', { maxLength: 250 })}{choice('status', 'Status *', ['Active', 'Inactive'], { required: true })}
    </>}
    {type === 'drive' && <>
      {old && driveStatusOptions.length > 0 && <div className="placement-drive-status placement-full">
        {choice('registrationStatus', 'Registration Status', driveStatusOptions)}
        <button type="button" disabled={busy} onClick={applyDriveStatus}>Save status</button>
        {statusError && <p className="placement-error" role="alert">{statusError}</p>}
      </div>}
      <div className="placement-company-field">{choice('companyId', 'Company *', data.companies.filter(row => row.status !== 'Inactive' || String(row.id) === String(form.companyId)).map(row => ({ value: row.id, label: row.name })), { required: true, searchable: true, hidePlaceholder: true })}
        {onAddCompany && <button type="button" onClick={() => onAddCompany(form)}>Add Company</button>}
      </div>
      {field('title', 'Drive Title *', { required: true, maxLength: 200 })}
      {field('role', 'Job Role *', { required: true, maxLength: 150, placeholder: 'e.g. Software Engineer' })}{choice('employmentType', 'Job Type *', ['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'APPRENTICESHIP'], { required: true })}
      {field('jobApplicationUrl', 'Job Application URL *', { type: 'url', required: true, maxLength: 1000, placeholder: 'https://company.example/jobs/...' })}
      {field('eligibilityCriteria', 'Eligibility Criteria *', { required: true, maxLength: 2000, placeholder: 'Describe the student eligibility requirements.' })}
      {field('driveStartAt', 'Drive Start *', { type: 'datetime-local', required: true, presets: [{ label: '09:30 AM', time: '09:30', days: 1 }, { label: '10:00 AM', time: '10:00', days: 1 }, { label: '02:00 PM', time: '14:00', days: 1 }, { label: '05:00 PM', time: '17:00', days: 1 }] })}
      {field('driveEndAt', 'Drive End', { type: 'datetime-local', min: form.driveStartAt, fallbackDate: form.driveStartAt, presets: [{ label: '05:00 PM', time: '17:00' }, { label: '06:00 PM', time: '18:00' }, { label: '+1 Day 6 PM', time: '18:00', days: 1 }] })}
      {field('applicationOpenAt', 'Registration Start *', { type: 'datetime-local', required: true, max: form.driveStartAt, presets: [{ label: 'Now', time: 'now' }, { label: '09:00 AM', time: '09:00' }] })}
      {field('applicationCloseAt', 'Registration End *', { type: 'datetime-local', required: true, min: form.applicationOpenAt, max: form.driveEndAt || form.driveStartAt, fallbackDate: form.driveEndAt || form.driveStartAt, presets: [{ label: '05:00 PM', time: '17:00' }, { label: '06:00 PM', time: '18:00' }, { label: '11:59 PM', time: '23:59' }] })}
      {field('ctcMin', 'Minimum Annual CTC (₹)', { type: 'number', min: 0, step: '.01', placeholder: 'Optional lower end', hint: placementLpaHint(form.ctcMin, form.currencyCode) })}{field('ctcMax', 'Maximum Annual CTC (₹) *', { type: 'number', min: form.ctcMin || 0, step: '.01', required: true, placeholder: 'e.g. 650000 for 6.5 LPA', hint: placementLpaHint(form.ctcMax, form.currencyCode) })}
      {field('monthlyStipend', 'Monthly Stipend (₹)', { type: 'number', min: 0, step: '.01', placeholder: 'Optional internship stipend' })}{field('vacancies', 'Vacancies', { type: 'number', min: 1, step: 1, placeholder: 'Openings count' })}
      {choice('driveType', 'Recruitment Mode *', ['ON_CAMPUS', 'OFF_CAMPUS', 'POOLED', 'VIRTUAL'], { required: true })}{field('venue', 'Venue *', { required: true, maxLength: 250, placeholder: 'e.g. Placement Seminar Hall' })}
      {field('jobLocation', 'Job Location', { maxLength: 250, placeholder: 'e.g. Hyderabad, Bengaluru' })}{field('meetingUrl', form.driveType === 'VIRTUAL' ? 'Meeting URL *' : 'Meeting URL', { type: 'url', required: form.driveType === 'VIRTUAL', placeholder: form.driveType === 'VIRTUAL' ? 'https://meet.google.com/...' : 'Required only for Virtual drives' })}
      <label className="placement-full">Selection Rounds<textarea rows={2} maxLength={1000} placeholder="e.g. Aptitude, Coding, Technical, HR" value={form.selectionRounds || ''} onChange={event => setForm(current => ({ ...current, selectionRounds: event.target.value }))} /><small>Enter the planned rounds separated by commas or new lines.</small></label>
      {field('driveCode', old ? 'Drive Code *' : 'Drive Code', { required: Boolean(old), maxLength: 50, placeholder: old ? '' : 'Auto-generated if blank' })}
      <label className="placement-full">Job Description<textarea rows={3} maxLength={10000} value={form.description || ''} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} /></label>
      <p className="placement-hint placement-full">{old ? 'Set the drive to Published, then open registration when students can apply.' : 'The drive is saved as a draft. Publish it when registration is ready.'}</p>
    </>}
    {type === 'application' && <>
      {(data.resourceErrors?.drives || data.resourceErrors?.students) && <div className="placement-hint placement-full" role="alert">
        <strong>Some application choices could not be loaded.</strong>{' '}
        {data.resourceErrors?.drives && <span>Drives: {data.resourceErrors.drives.message} </span>}
        {data.resourceErrors?.students && <span>Students: {data.resourceErrors.students.message} </span>}
        <button type="button" onClick={onRetry}>Retry loading choices</button>
      </div>}
      {choice('driveId', 'Drive *', [...data.drives].sort((a, b) => Number(b.driveStatus === 'REGISTRATION_OPEN') - Number(a.driveStatus === 'REGISTRATION_OPEN')).map(row => ({ value: row.id, label: `${row.title} · ${row.role} · ${row.company || row.companyId} (${row.status || label(row.driveStatus)})` })), { required: true, disabled: Boolean(old), searchable: true })}
      {!data.resourceErrors?.drives && !data.drives.length && <p className="placement-hint placement-full">No drives are available for the selected college and academic year.</p>}
      {choice('studentId', 'Student *', data.students.map(row => ({ value: String(row.studentId || row.id), label: `${row.fullName || row.studentName || row.name} · ${row.rollNumber || row.admissionNumber || row.studentCode || row.studentId}` })), { required: true, disabled: Boolean(old), searchable: true })}
      {!data.resourceErrors?.students && !data.students.length && <p className="placement-hint placement-full">No active students were found for this college.</p>}
      <section className="placement-application-summary placement-full" aria-label="Application details">
        <div className="placement-application-summary__heading"><h3>Application details</h3><p>Details are filled from the selected student and drive.</p></div>
        <dl className="placement-details">
          {[
            ['Student Name', student?.studentName || student?.fullName || student?.name],
            ['Roll / Registration No.', student?.rollNumber || student?.admissionNumber || student?.studentCode],
            ['Branch', branch?.branchName || branch?.name || student?.branchName],
            ['Semester / Batch', [semester?.semesterName || semester?.name || (semesterId ? `Semester ${semesterId}` : ''), student?.graduationYear || student?.batchName || student?.admissionYear || student?.academicYearName].filter(Boolean).join(' / ')],
            ['Company', drive?.company],
            ['Job Role', drive?.role],
          ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{clean(value)}</dd></div>)}
        </dl>
        {!old && student && !String(student.courseName || student.course || '').replace(/[^a-z0-9]/gi, '').toUpperCase().startsWith('BTECH') && <p className="placement-error">Only B.Tech students can apply.</p>}
        {!old && drive && drive.applicationCloseAt && new Date(drive.applicationCloseAt) < new Date() && <p className="placement-hint">This registration has closed. Add a reason in Remarks to enter this application manually.</p>}
      </section>
      <label className="placement-field placement-full"><span>Student Resume {old ? '' : '*'}</span><input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required={!old} onChange={event => setForm(current => ({ ...current, resumeFile: event.target.files?.[0] || null }))} />{form.resumeFile && <small>{form.resumeFile.name}</small>}{errors.resumeFile && <small className="placement-error">{errors.resumeFile}</small>}</label>
      {field('remarks', !old && drive?.applicationCloseAt && Date.now() > new Date(drive.applicationCloseAt).getTime() ? 'Remarks *' : 'Remarks', { maxLength: 2000, required: !old && Boolean(drive?.applicationCloseAt && Date.now() > new Date(drive.applicationCloseAt).getTime()), placeholder: 'Required with a reason when entering after the registration closing date' })}
      <label className="placement-full">Cover Letter<textarea rows={3} maxLength={10000} placeholder="Optional applicant cover letter..." value={form.coverLetter || ''} onChange={event => setForm(current => ({ ...current, coverLetter: event.target.value }))} /></label>
    </>}
    {type === 'interview' && (() => {
      const interviewApps = data.applications.filter(row => !finalApplication(row) || row.id === form.applicationId)
      return <>
      {choice('applicationId', 'Application *', interviewApps.map(row => ({ value: row.id, label: `${row.studentName || row.studentId} · ${row.role} · ${row.companyName || row.companyId} (${label(row.applicationStatus)})` })), { required: true, disabled: Boolean(old), searchable: true })}
      {field('roundNumber', 'Round Number *', { type: 'number', min: 1, step: 1, required: true, disabled: Boolean(old) })}
      {field('roundName', 'Round Name *', { required: true, maxLength: 150 })}{choice('interviewRoundType', 'Round Type *', ['APTITUDE', 'CODING', 'GROUP_DISCUSSION', 'TECHNICAL', 'HR', 'MANAGERIAL', 'OTHER'], { required: true })}
      {field('scheduledAt', 'Date & Time *', { type: 'datetime-local', required: true, fallbackDate: interviewDrive ? placementLocalInput(interviewDrive.driveStartAt) : '', presets: [{ label: '09:30 AM', time: '09:30', days: 1 }, { label: '11:00 AM', time: '11:00', days: 1 }, { label: '02:00 PM', time: '14:00', days: 1 }, { label: '04:00 PM', time: '16:00', days: 1 }], hint: interviewDrive ? `Drive window: ${placementDateLabel(interviewDrive.driveStartAt)}${interviewDrive.driveEndAt ? ` to ${placementDateLabel(interviewDrive.driveEndAt)}` : ''}` : '' })}{choice('interviewMode', 'Interview Mode *', ['ONLINE', 'OFFLINE', 'TELEPHONE'], { required: true })}
      {field('venue', form.interviewMode === 'OFFLINE' ? 'Venue *' : 'Venue', { required: form.interviewMode === 'OFFLINE', maxLength: 250, placeholder: form.interviewMode === 'OFFLINE' ? 'Required for Offline interviews' : 'Optional' })}{field('meetingUrl', form.interviewMode === 'ONLINE' ? 'Meeting URL *' : 'Meeting URL', { type: 'url', required: form.interviewMode === 'ONLINE', placeholder: form.interviewMode === 'ONLINE' ? 'Required for Online interviews' : 'Optional' })}
      {field('interviewerName', 'Interviewer', { maxLength: 150 })}
      {!interviewApps.length && <p className="placement-hint placement-full">No active applications available yet. Submit an eligible student application in the Applications tab first.</p>}
      {selectedApplication && <p className="placement-hint placement-full">{selectedApplication.studentName} · {selectedApplication.role} · {selectedApplication.status}</p>}
    </>})()}
    {type === 'offer' && (() => {
      const offerApps = data.applications.filter(row => !finalApplication(row))
      return <>
      {choice('applicationId', 'Application *', offerApps.map(row => ({ value: row.id, label: `${row.studentName || row.studentId} · ${row.companyName || row.companyId} · ${row.role} (${label(row.applicationStatus)})` })), { required: true, searchable: true })}
      {choice('selectionStatus', 'Selection Decision *', ['SELECTED', 'REJECTED', 'ON_HOLD'], { required: true })}
      {field('role', form.selectionStatus === 'SELECTED' ? 'Offered Job Title *' : 'Offered Job Title', { required: form.selectionStatus === 'SELECTED', maxLength: 150 })}{field('offeredCtc', 'Offered Annual CTC (₹)', { type: 'number', min: 0, step: '.01', hint: placementLpaHint(form.offeredCtc) })}
      {field('monthlyStipend', 'Monthly Stipend (₹)', { type: 'number', min: 0, step: '.01' })}{field('location', 'Job Location', { maxLength: 250 })}
      {field('expectedJoiningDate', 'Expected Joining Date', { type: 'date' })}{field('remarks', 'Remarks', { maxLength: 2000 })}
      {!offerApps.length && <p className="placement-hint placement-full">No pending applications available yet. Submit an eligible student application and complete interview rounds first.</p>}
      {selectedApplication && <p className="placement-hint placement-full">{canFinalizeSelection(selectedApplication, data.interviews) ? 'All interview rounds are completed and passed — ready to record selection.' : `Current status is ${label(selectedApplication.applicationStatus)}. Marking Selected requires at least one completed and passed interview round.`}</p>}
    </>})()}
  </PlacementForm>
}

const hiddenDetailKeys = new Set(['id', 'apiId', 'collegeId', 'academicYearId', 'driveId', 'companyId', 'applicationId', 'interviewId', 'selectionId', 'studentId', 'matchedRuleId', 'createdBy', 'updatedBy', 'deletedAt', 'deletedBy', 'decidedBy', 'evaluatedBy', 'coordinatorUserId', 'interviewerUserId', 'eligibleBranches', 'applicantsCount'])
const moneyDetailKeys = new Set(['ctcMin', 'ctcMax', 'offeredCtc', 'monthlyStipend'])
const dateDetailKeys = new Set(['driveStartAt', 'driveEndAt', 'applicationOpenAt', 'applicationCloseAt', 'appliedAt', 'withdrawnAt', 'scheduledAt', 'completedAt', 'decisionAt', 'offerIssuedAt', 'offerExpiresAt', 'offerRespondedAt', 'joinedAt', 'createdAt', 'updatedAt'])
const enumDetailKeys = new Set(['employmentType', 'driveType', 'driveStatus', 'eligibilityStatus', 'applicationStatus', 'roundType', 'interviewMode', 'interviewStatus', 'interviewResult', 'selectionStatus', 'offerStatus'])
function recordFields(record) {
  const currency = record?.currencyCode || 'INR'
  return Object.entries(record || {}).filter(([key, value]) => !hiddenDetailKeys.has(key) && value !== null && value !== undefined && value !== '').map(([key, value]) => [
    key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, first => first.toUpperCase()),
    typeof value === 'object' ? JSON.stringify(value, null, 2)
      : moneyDetailKeys.has(key) ? placementMoney(value, currency)
      : key === 'expectedJoiningDate' ? placementDateOnlyLabel(value)
      : dateDetailKeys.has(key) ? placementDateLabel(value)
      : enumDetailKeys.has(key) ? label(value)
      : String(value),
  ])
}

function PlacementDetails({ dialog, data, scope, canEdit, onEdit, onClose }) {
  const { type, row } = dialog
  const [details, setDetails] = useState(null)
  const [error, setError] = useState('')
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const collection = { company: 'companies', drive: 'drives', application: 'applications', interview: 'interviews', offer: 'selections' }[type]
    api.call(`placements/${collection}/${api.requireId(row.id)}`, { query: { collegeId: scope.collegeId } }).then(result => {
      if (active) {
        const fetched = api.record(api.unwrap(result))
        const context = {}
        if (row.studentName && !fetched.studentName) context.studentName = row.studentName
        if (row.rollNumber && !fetched.rollNumber) context.rollNumber = row.rollNumber
        if ((row.companyName || row.company) && !fetched.companyName) context.companyName = row.companyName || row.company
        if (row.role && !fetched.role && !fetched.jobTitle && !fetched.offeredJobTitle) context.jobRole = row.role
        setDetails({ ...context, ...fetched })
      }
    }).catch(failure => { if (active) setError(failure.message) })
    if (type === 'application') {
      api.list(`placements/applications/${row.id}/interviews`, { collegeId: scope.collegeId }).then(result => {
        if (active) setHistory(result)
      }).catch(failure => { if (active) setHistoryError(failure.message) })
    }
    return () => { active = false }
  }, [type, row.id, scope.collegeId, attempt])
  const selection = type === 'application' && data.offers.find(offer => String(offer.applicationId) === String(row.id))
  const editable = type === 'company' || type === 'drive' || (type === 'application' && !finalApplication(row)) || (type === 'interview' && row.interviewStatus === 'SCHEDULED')
  return <ViewDialog title={`${label(type)} Details`} icon={FiFileText} maxWidth="820px" className="placement-dialog" showExport={false} onClose={onClose}
    footerActions={canEdit && editable && <button className="placement-primary" onClick={onEdit}>Edit</button>}>
    {error ? <p className="placement-error" role="alert">{error} <button onClick={() => { setError(''); setDetails(null); setAttempt(attempt + 1) }}>Retry</button></p> : !details ? <p role="status">Loading details…</p> : <dl className="placement-details">
      {recordFields(details).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>}
    {type === 'application' && <section className="placement-history">
      <h3>Interview History</h3>
      {historyError ? <p role="alert" className="placement-error">{historyError}</p> : history === null ? <p role="status">Loading interview history…</p> : history.length ? history.map(round => <article key={round.interviewId}>
        <strong>{round.roundNumber}. {round.roundName}</strong><span>{placementDateLabel(round.scheduledAt)}</span>
        <span>{label(round.interviewStatus)} · {label(round.interviewResult)}</span><p>{round.feedback}</p>
      </article>) : <p>No interview rounds recorded.</p>}
      {selection && <><h3>Selection / Offer</h3><dl className="placement-details">{recordFields(selection).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></>}
    </section>}
  </ViewDialog>
}

const blankRule = { ruleName: '', branchId: '', courseId: '', graduationYear: '', minCgpa: '', maxActiveBacklogs: '', description: '', status: true }

function EligibilityRules({ drive, data, branches, scope, run, canCreate, canEdit, canDelete, busy, onClose }) {
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const rules = data.rules.filter(row => String(row.driveId) === String(drive.id))
  const lookupError = data.relatedErrors?.[`rules-${drive.id}`]
  const field = (name, title, props = {}) => <Field {...props} name={name} title={title} form={editing} setForm={setEditing} />
  const save = async event => {
    event.preventDefault()
    if (lock.current || !editing || !(editing.eligibilityRuleId ? canEdit : canCreate)) return
    lock.current = true; setPending(true); setError('')
    try {
      const body = { ruleName: editing.ruleName.trim(), courseId: numeric(editing.courseId), branchId: numeric(editing.branchId), graduationYear: numeric(editing.graduationYear), minCgpa: numeric(editing.minCgpa), maxActiveBacklogs: numeric(editing.maxActiveBacklogs), allowAlreadyPlaced: true, description: editing.description || null, status: Boolean(editing.status) }
      const path = `placements/drives/${drive.id}/eligibility-rules${editing.eligibilityRuleId ? `/${editing.eligibilityRuleId}` : ''}`
      await run(() => api.call(path, { method: editing.eligibilityRuleId ? 'PUT' : 'POST', query: { collegeId: scope.collegeId }, body }), 'Eligibility rule saved.')
      setEditing(null)
    } catch (failure) { setError(failure.message) }
    finally { lock.current = false; setPending(false) }
  }
  const remove = async () => {
    if (!canDelete || lock.current) return
    lock.current = true; setPending(true); setError('')
    try {
      await run(() => api.call(`placements/drives/${drive.id}/eligibility-rules/${deleting.eligibilityRuleId}`, { method: 'DELETE', query: { collegeId: scope.collegeId } }), 'Eligibility rule removed.')
      setDeleting(null)
    } catch (failure) { setError(failure.message) }
    finally { lock.current = false; setPending(false) }
  }
  return <ViewDialog title={`Eligibility Rules · ${drive.title}`} icon={FiLayers} maxWidth="820px" className="placement-dialog" showExport={false} busy={busy || pending} onClose={onClose}
    footerContent={<><button disabled={pending || busy} onClick={onClose}>Done</button>{editing && <button className="placement-primary" type="submit" form="placement-rule-form" disabled={pending || busy}>{pending || busy ? 'Saving…' : 'Save Rule'}</button>}</>}>
    {lookupError && <p role="alert" className="placement-error">Eligibility rules could not be loaded. {lookupError.message}</p>}
    <p className="placement-hint">Students must match at least one active rule. Leave branch or graduation batch blank to apply the rule across all branches or batches.</p>
    {deleting ? <div><p>Remove eligibility rule “{deleting.ruleName}”?</p><button disabled={pending || busy} onClick={() => setDeleting(null)}>Keep Rule</button> <button disabled={pending || busy} onClick={remove}>Remove Rule</button></div> : <>
      <div className="placement-table-scroll"><table className="placement-table placement-rule-table"><thead><tr><th>Rule</th><th>Branch</th><th>Graduation Batch</th><th>Minimum CGPA</th><th>Maximum Backlogs</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {rules.map(rule => <tr key={rule.eligibilityRuleId}><td>{rule.ruleName}</td><td>{branches.find(item => String(item.branchId || item.id) === String(rule.branchId))?.branchName || branches.find(item => String(item.branchId || item.id) === String(rule.branchId))?.name || 'Any branch'}</td><td>{rule.graduationYear || 'Any batch'}</td><td>{rule.minCgpa ?? 'No minimum'}</td><td>{rule.maxActiveBacklogs ?? 'No limit'}</td><td>{rule.status ? 'Active' : 'Inactive'}</td><td><div className="placement-row-actions">{canEdit && <button onClick={() => { setError(''); setEditing({ ...blankRule, ...rule, branchId: rule.branchId ?? '', courseId: rule.courseId ?? '', graduationYear: rule.graduationYear ?? '', status: Boolean(rule.status) }) }}>Edit</button>}{canDelete && <button onClick={() => setDeleting(rule)}>Remove</button>}</div></td></tr>)}
        {!rules.length && <tr><td colSpan={7}>No eligibility rules saved.</td></tr>}
      </tbody></table></div>
      {!editing && canCreate && <button onClick={() => { setError(''); setEditing({ ...blankRule }) }}><FiPlus /> Add Rule</button>}
      {editing && <form id="placement-rule-form" className="placement-form" onSubmit={save}><fieldset disabled={busy || pending}>
        {field('ruleName', 'Rule Name *', { required: true, maxLength: 150 })}
        <label>Branch<select aria-label="Eligibility branch" value={editing.branchId ?? ''} onChange={event => { const branchId = event.target.value; const selected = branches.find(item => String(item.branchId || item.id) === branchId); setEditing(current => ({ ...current, branchId, courseId: selected?.courseId ?? '' })) }}><option value="">Any branch</option>{branches.map(item => <option key={item.branchId || item.id} value={item.branchId || item.id}>{item.branchName || item.name}</option>)}</select></label>
        {field('graduationYear', 'Graduation Batch / Year', { type: 'number', min: 1900, max: 9999, step: 1, placeholder: 'e.g. 2027' })}
        {field('minCgpa', 'Minimum CGPA', { type: 'number', min: 0, max: 10, step: '.01' })}
        {field('maxActiveBacklogs', 'Maximum Active Backlogs', { type: 'number', min: 0, step: 1 })}
        <label className="placement-checkbox"><input type="checkbox" checked={editing.status} onChange={event => setEditing(current => ({ ...current, status: event.target.checked }))} />Active rule</label>
        <label className="placement-full">Description<textarea rows={2} maxLength={1000} value={editing.description || ''} onChange={event => setEditing(current => ({ ...current, description: event.target.value }))} /></label>
        <button type="button" onClick={() => setEditing(null)}>Cancel Rule Edit</button>
      </fieldset></form>}
    </>}
    {error && <p role="alert" className="placement-error">{error}</p>}
  </ViewDialog>
}

function EligibilityReview({ drive, data, scope, run, canEdit, busy, onClose }) {
  const [mode, setMode] = useState('single')
  const [form, setForm] = useState({ studentId: '' })
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkSummary, setBulkSummary] = useState(null)
  const selected = data.eligibility.find(row => String(row.driveId) === String(drive.id) && String(row.studentId) === String(form.studentId))
  const field = (name, title, props) => <Field {...props} name={name} title={title} form={form} setForm={setForm} />
  const toggleStudent = id => setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const buildCriteria = () => {
    const criteria = {}
    ;['studentCgpa', 'studentPercentage', 'tenthPercentage', 'twelfthPercentage', 'activeBacklogs', 'educationGapYears', 'graduationYear'].forEach(key => { criteria[key] = numeric(form[key]) })
    return criteria
  }
  const submit = async () => {
    if (!canEdit) throw new Error('You do not have permission to evaluate eligibility.')
    if (mode === 'bulk') {
      if (!selectedIds.length) throw new Error('Select at least one student for bulk evaluation.')
      const criteria = buildCriteria()
      const students = selectedIds.map(id => ({ studentId: api.requireId(id, 'student'), ...criteria }))
      const response = await run(() => api.call(`placements/drives/${drive.id}/eligibility/evaluate-bulk`, { method: 'POST', query: { collegeId: scope.collegeId }, body: { students } }), 'Bulk eligibility evaluation completed.')
      const summary = api.unwrap(response)
      setBulkSummary(summary || { evaluatedCount: students.length })
      return
    }
    if (!form.studentId) throw new Error('Select a saved student.')
    const body = { studentId: api.requireId(form.studentId, 'student'), ...buildCriteria() }
    await run(() => api.call(`placements/drives/${drive.id}/eligibility/evaluate`, { method: 'POST', query: { collegeId: scope.collegeId }, body }), 'Eligibility evaluated.')
  }
  return <PlacementForm title={`Verify Eligibility · ${drive.title}`} busy={busy} onClose={onClose} onSubmit={submit} submitLabel={mode === 'bulk' ? 'Evaluate Selected' : 'Evaluate Eligibility'}
    footer={!canEdit ? <span>View access only</span> : <button type="button" onClick={() => { setBulkSummary(null); setMode(current => current === 'single' ? 'bulk' : 'single') }}>{mode === 'single' ? 'Bulk Evaluate' : 'Single Student'}</button>}>
    {mode === 'single' ? (
      <Choice name="studentId" title="Student *" placeholder="Select student" searchable required form={form} setForm={setForm} options={data.students.map(row => ({ value: String(row.studentId || row.id), label: `${row.fullName || row.studentName || row.name} · ${row.rollNumber || row.admissionNumber || row.studentCode || row.studentId}` }))} />
    ) : (
      <div className="placement-full">
        <div className="placement-row-actions" style={{ marginBottom: 6 }}>
          <strong>Select students ({selectedIds.length}/{data.students.length})</strong>
          <button type="button" onClick={() => setSelectedIds(selectedIds.length === data.students.length ? [] : data.students.map(row => String(row.studentId || row.id)))}>{selectedIds.length === data.students.length ? 'Clear All' : 'Select All'}</button>
        </div>
        <div className="placement-bulk-list">
          {data.students.map(row => {
            const id = String(row.studentId || row.id)
            const currentEval = data.eligibility.find(item => String(item.driveId) === String(drive.id) && String(item.studentId) === id)
            return <label key={id} className="placement-checkbox placement-bulk-item">
              <span><input type="checkbox" checked={selectedIds.includes(id)} onChange={() => toggleStudent(id)} /> {row.fullName || row.studentName || row.name} ({row.rollNumber || row.admissionNumber || row.studentCode || id})</span>
              <small>{currentEval ? label(currentEval.eligibilityStatus) : 'Not evaluated'}</small>
            </label>
          })}
          {!data.students.length && <p className="placement-hint">No students found in this college.</p>}
        </div>
      </div>
    )}
    <p className="placement-hint">Enter verified academic values. Leave unavailable values blank.</p>
    {canEdit && <>
      {field('studentCgpa', 'CGPA', { type: 'number', min: 0, max: 10, step: '.01' })}{field('studentPercentage', 'Percentage', { type: 'number', min: 0, max: 100, step: '.01' })}
      {field('tenthPercentage', 'Class 10 Percentage', { type: 'number', min: 0, max: 100, step: '.01' })}{field('twelfthPercentage', 'Class 12 Percentage', { type: 'number', min: 0, max: 100, step: '.01' })}
      {field('activeBacklogs', 'Active Backlogs', { type: 'number', min: 0, step: 1 })}{field('educationGapYears', 'Education Gap (Years)', { type: 'number', min: 0, step: 1 })}
      {field('graduationYear', 'Passing Year', { type: 'number', min: 1900, max: 9999, step: 1 })}
    </>}
    {mode === 'single' ? (
      <div className="placement-full" role="status">{data.relatedErrors?.[`eligibility-${drive.id}`] ? 'Eligibility records are unavailable.' : selected ? <><strong>{label(selected.eligibilityStatus)}</strong><p>{selected.reason}</p></> : 'Eligibility has not been evaluated for this student.'}</div>
    ) : bulkSummary && (
      <div className="placement-full" role="status"><strong>Batch evaluated: {bulkSummary.evaluatedCount ?? 0}</strong> · Eligible: {bulkSummary.eligibleCount ?? 0} · Not Eligible: {bulkSummary.notEligibleCount ?? 0} · Pending: {bulkSummary.pendingCount ?? 0} · Skipped: {bulkSummary.skippedCount ?? 0}</div>
    )}
  </PlacementForm>
}

function PlacementAction({ dialog, data, scope, run, allowed, busy, onClose }) {
  const { operation, type, row } = dialog
  const selectionDrive = operation === 'selection' ? data.drives.find(item => String(item.id) === String(row.driveId)) : null
  const selectionReady = operation === 'selection' ? canFinalizeSelection(row, data.interviews) : false
  const [form, setForm] = useState(() => ({
    status: '',
    reason: '',
    interviewResult: '',
    completedAt: placementLocalInput(new Date().toISOString()),
    selectionStatus: operation === 'selection' ? (selectionReady ? 'SELECTED' : 'ON_HOLD') : '',
    role: operation === 'selection' ? (row.role || selectionDrive?.role || '') : '',
    offeredCtc: operation === 'selection' && (selectionDrive?.ctcMax != null || selectionDrive?.ctcMin != null) ? String(selectionDrive.ctcMax ?? selectionDrive.ctcMin) : '',
    monthlyStipend: operation === 'selection' && selectionDrive?.monthlyStipend != null ? String(selectionDrive.monthlyStipend) : '',
    location: operation === 'selection' ? (selectionDrive?.jobLocation || '') : '',
    expectedJoiningDate: row.expectedJoiningDate ? String(row.expectedJoiningDate).slice(0, 10) : '',
    offerStatus: '',
  }))
  const field = (name, title, props = {}) => <Field {...props} name={name} title={title} form={form} setForm={setForm} />
  const choice = (name, title, options) => <Choice name={name} title={title} options={options} form={form} setForm={setForm} required />
  const transitions = type === 'drive' ? driveTransitions[status(row.driveStatus)] || [] : type === 'application' ? applicationTransitions[status(row.applicationStatus)] || [] : ['CANCELLED', 'NO_SHOW']
  const submit = async () => {
    if (!allowed) throw new Error('You do not have permission to perform this action.')
    const query = { collegeId: scope.collegeId }
    let endpoint, body, method = 'PATCH'
    if (operation === 'delete') {
      endpoint = `placements/${type === 'company' ? 'companies' : 'drives'}/${row.id}`
      method = 'DELETE'
    } else if (operation === 'status') {
      if (!transitions.includes(form.status)) throw new Error('Select a valid next status.')
      if (form.status === 'WITHDRAWN' && !form.reason.trim()) throw new Error('Enter the withdrawal reason.')
      endpoint = `placements/${({ drive: 'drives', application: 'applications', interview: 'interviews' })[type]}/${row.id}/status`
      body = { status: form.status, reason: form.reason || null }
    } else if (operation === 'result') {
      if (!form.interviewResult) throw new Error('Select the interview result.')
      const completedAt = placementUtc(form.completedAt)
      if (!completedAt || new Date(completedAt) > new Date()) throw new Error('Completion time cannot be in the future.')
      if (form.score && (!form.maxScore || Number(form.score) > Number(form.maxScore))) throw new Error('Score must be within the maximum score.')
      endpoint = `placements/interviews/${row.id}/result`
      body = { interviewResult: form.interviewResult, completedAt, score: numeric(form.score), maxScore: numeric(form.maxScore), feedback: form.feedback || null }
    } else if (operation === 'selection') {
      if (!form.selectionStatus) throw new Error('Select a decision.')
      if (form.selectionStatus === 'SELECTED') {
        if (!String(form.role || '').trim()) throw new Error('Enter the offered job title when marking selected.')
        if (!selectionReady) throw new Error('Complete and pass at least one interview round before marking Selected (or mark On Hold / Rejected).')
      }
      await run(() => api.savePlacement('offer', { ...form, applicationId: row.id, expectedJoiningDate: form.expectedJoiningDate || null }, false, scope, data), 'Selection decision recorded.')
      onClose(); return
    } else if (operation === 'offer') {
      if (!offerTransitions[row.offerStatus]?.includes(form.offerStatus)) throw new Error('Select a valid offer status.')
      const offerExpiresAt = placementUtc(form.offerExpiresAt)
      if (form.offerStatus === 'ISSUED' && offerExpiresAt && new Date(offerExpiresAt) <= new Date()) throw new Error('Offer expiry must be in the future.')
      endpoint = `placements/selections/${row.id}/offer`
      body = { offerStatus: form.offerStatus, expectedJoiningDate: form.expectedJoiningDate || null }
      if (form.offerStatus === 'ISSUED') {
        body.offerLetterPath = form.offerLetterPath || null
        body.offerExpiresAt = offerExpiresAt
      }
    } else if (operation === 'join') endpoint = `placements/selections/${row.id}/joined`
    else throw new Error('This operation is unavailable.')
    await run(() => api.call(endpoint, { method, body, query }), operation === 'delete' ? 'Record removed.' : 'Record updated.')
    onClose()
  }
  const title = ({ delete: 'Delete Record', status: 'Update Status', result: 'Record Interview Result', selection: 'Record Selection Decision', offer: 'Manage Offer', join: 'Record Joining' })[operation]
  return <PlacementForm title={title} busy={busy} onSubmit={submit} onClose={onClose} submitLabel={operation === 'delete' ? 'Delete' : operation === 'join' ? 'Confirm Joined' : 'Save'}>
    <p className="placement-full">{row.title || row.name || row.studentName || `Record ${row.id}`} {row.role && `· ${row.role}`}</p>
    {operation === 'delete' && <p className="placement-full">Delete this record?</p>}
    {operation === 'join' && <p className="placement-full">Confirm that this student has joined the company. The joining date is recorded by the server.</p>}
    {operation === 'status' && <>{choice('status', 'Next Status *', transitions)}{type !== 'drive' && field('reason', 'Reason', { required: form.status === 'WITHDRAWN', maxLength: 1000 })}</>}
    {operation === 'result' && <>
      {choice('interviewResult', 'Interview Result *', ['PASSED', 'FAILED', 'ON_HOLD'])}{field('completedAt', 'Completed At *', { type: 'datetime-local', required: true })}
      {field('score', 'Score', { type: 'number', min: 0, max: form.maxScore || undefined, step: '.01' })}{field('maxScore', 'Maximum Score', { type: 'number', min: '.01', step: '.01' })}
      <label className="placement-full">Feedback<textarea rows={3} maxLength={10000} value={form.feedback || ''} onChange={event => setForm(current => ({ ...current, feedback: event.target.value }))} /></label>
    </>}
    {operation === 'selection' && <>
      {choice('selectionStatus', 'Decision *', ['SELECTED', 'REJECTED', 'ON_HOLD'])}{field('role', 'Offered Job Title', { required: form.selectionStatus === 'SELECTED', maxLength: 150 })}
      {field('offeredCtc', 'Offered Annual CTC (₹)', { type: 'number', min: 0, step: '.01', hint: placementLpaHint(form.offeredCtc) })}{field('monthlyStipend', 'Monthly Stipend (₹)', { type: 'number', min: 0, step: '.01' })}
      {field('location', 'Job Location', { maxLength: 250 })}{field('expectedJoiningDate', 'Expected Joining Date', { type: 'date' })}
      {field('remarks', 'Remarks', { maxLength: 2000 })}
      <p className="placement-hint placement-full">{selectionReady ? 'All interview rounds are completed and passed — ready to record selection.' : `Current status is ${label(row.applicationStatus)}. Marking Selected requires at least one completed and passed interview round.`}</p>
    </>}
    {operation === 'offer' && <>
      {choice('offerStatus', 'Offer Status *', offerTransitions[row.offerStatus] || [])}
      {form.offerStatus === 'ISSUED' && <>{field('offerLetterPath', 'Offer Letter Document Path', { maxLength: 1000 })}{field('offerExpiresAt', 'Offer Expiry', { type: 'datetime-local', presets: [{ label: '+7 Days 6 PM', time: '18:00', days: 7 }, { label: '11:59 PM', time: '23:59', days: 7 }] })}</>}
      {field('expectedJoiningDate', 'Expected Joining Date', { type: 'date' })}
    </>}
  </PlacementForm>
}
