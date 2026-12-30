import { campusApi } from '../../api/apiEndpoints.js'
import ViewDialog from '../../components/ViewDialog.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Building2, Pencil, Plus, Search, Trash2, RotateCcw } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { lookupIndianPincode } from '../../api/apiEndpoints.js'
import { getCollegeById, unwrapCollegeRecord, getCollegeLogoUrl } from '../../auth/collegeApi.js'
import './CollegeProfile.css'
import { saveCampusMode } from '../../utils/campusSelection.js'

export default function CollegeProfile({ EditForm }) {
  const context = useAcademic()
  const { access, canAction, loading: accessLoading } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const assignedId = isSuperAdmin ? context.selectedCollegeId : String(access?.primaryCollegeId ?? access?.collegeId ?? '')
  const [state, setState] = useState({ loading: true, row: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    let active = true
    setEditing(false)
    if (accessLoading || context.loading) return
    if (!assignedId) { setState({ loading: false, row: null, error: 'Your account has no assigned college. Contact the platform administrator.' }); return }
    setState({ loading: true, row: null, error: '' })
    getCollegeById(assignedId).then(response => {
      const row = unwrapCollegeRecord(response?.data ?? response)
      if (String(row?.id ?? row?.collegeId ?? row?.CollegeId ?? '') !== String(assignedId)) throw new Error('The returned college does not match your authorized college.')
      if (active) setState({ loading: false, row, error: '' })
    }).catch(error => { if (active) setState({ loading: false, row: null, error: error.message || 'Unable to load college profile.' }) })
    return () => { active = false }
  }, [assignedId, attempt, accessLoading, context.loading])
  const responseMatchesAssignment = String(state.row?.id ?? state.row?.collegeId ?? state.row?.CollegeId ?? '') === String(assignedId)
  const record = responseMatchesAssignment ? state.row || {} : {}
  const row = { ...(record.addressDetails || record.addressInfo || {}), ...(record.contactDetails || record.contactInfo || {}), ...(record.administration || record.principalDetails || {}), ...(record.accreditationDetails || {}), ...record }
  const value = (...keys) => keys.map(key => row[key]).find(item =>
    ['string', 'number', 'boolean'].includes(typeof item) && String(item).trim() !== '')
  const sections = [
    ['College Identity', [['College Name', value('collegeName','name')], ['College Code',value('collegeCode','code')], ['College Type',value('collegeType','type')], ['University / Affiliation',value('universityName','university','affiliation')], ['Established Year',value('establishedYear','establishmentYear')], ['Accreditation',value('accreditation','accreditationStatus')]]],
    ['Address', [['Address',value('addressLine1','address')],['Address Line 2',value('addressLine2')],['City',value('city')],['District',value('district')],['State',value('state')],['PIN Code',value('pincode','pinCode')]]],
    ['Contact & Administration', [['Official Email',value('email','collegeEmail')],['Contact Number',value('contactNumber','contact','phoneNumber')],['Website',value('website')],['Principal / Authorized Contact',value('principalName','principal')],['Principal Email',value('principalEmail')],['Principal Contact',value('principalContact')]]],
  ]
  const name = value('collegeName','name') || 'College Profile'
  const metadata = [value('collegeCode', 'code'), value('universityName', 'university', 'affiliation')].filter(Boolean)
  const location = [value('city'), value('district'), value('state')]
    .filter((item, index, items) => item && items.findIndex(candidate => String(candidate).trim().toLowerCase() === String(item).trim().toLowerCase()) === index)
    .join(', ')
  const savedSummary = value('aboutCollege', 'collegeSummary', 'collegeDescription', 'description')
  const summaryFacts = [
    value('collegeType', 'type') && `classified as ${value('collegeType', 'type')}`,
    value('universityName', 'university', 'affiliation') && `affiliated with ${value('universityName', 'university', 'affiliation')}`,
    location && `located in ${location}`,
  ].filter(Boolean)
  const collegeSummary = savedSummary || (summaryFacts.length
    ? `${name} is ${summaryFacts.join(', ')}.`
    : `Institutional identity, address, and contact details for ${name} are shown in this profile.`)
  const renderSection = ([heading, fields]) => {
    const savedFields = fields.filter(([, data]) => data != null)
    return <section key={heading}>
      <h3>{heading}</h3>
      {savedFields.length ? <dl>
        {savedFields.map(([label, data]) => <div key={label}><dt>{label}</dt><dd>{String(data)}</dd></div>)}
      </dl> : <p className="college-profile-empty">No details saved.</p>}
    </section>
  }
  const rawStatus = String(value('status', 'isActive') ?? '').trim().toLowerCase()
  const status = ['true', '1', 'active'].includes(rawStatus) ? 'Active'
    : ['false', '0', 'inactive', 'disabled'].includes(rawStatus) ? 'Inactive' : 'Status unavailable'
  const logoUrl = getCollegeLogoUrl(assignedId, value('logoPath', 'logoUrl', 'logo'))
  return <DashboardLayout><main className="college-profile-workspace">
    <div className="college-profile-heading">
      <PageHeader title="College Profile" />
      <Link className="erp-btn erp-btn--secondary" to="/settings"><ArrowLeft size={15} aria-hidden="true" /> Global Settings</Link>
    </div>
    {state.loading || accessLoading || context.loading || (!state.error && !responseMatchesAssignment) ? <AsyncState status="loading" title="Loading college profile…" /> : state.error ? <AsyncState status="error" message={state.error} onRetry={() => setAttempt(current => current + 1)} /> : <>
      <section className="college-profile-identity" aria-label="College overview">
        <div className="college-profile-logo" aria-hidden="true">
          <Building2 size={25} />
          {logoUrl && <img key={logoUrl} src={logoUrl} alt="" onError={event => { event.currentTarget.hidden = true }} />}
        </div>
        <div className="college-profile-summary">
          <h2>{name}</h2>
          <div className="college-profile-meta">
            {metadata.length > 0 && <span>{metadata.join(' · ')}</span>}
            <span className="college-profile-status" data-active={status === 'Active'}>{status}</span>
          </div>
        </div>
        {EditForm && canAction('/college-institution-management', 'edit') &&
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => setEditing(true)}>
            <Pencil size={15} aria-hidden="true" /> Edit Profile
          </button>}
      </section>
      <div className="college-profile-sections">
        <div className="college-profile-column">
          {renderSection(sections[0])}
          <section className="college-profile-about" aria-labelledby="college-profile-about-title">
            <h3 id="college-profile-about-title">College Summary</h3>
            <p>{collegeSummary}</p>
          </section>
        </div>
        <div className="college-profile-column">{sections.slice(1).map(renderSection)}</div>
      </div>
    </>}
    {editing && EditForm && <EditForm key={assignedId} editId={assignedId} college={record} profile={record} onDismiss={() => setEditing(false)} onSaved={async () => { setEditing(false); setAttempt(current => current + 1); await context.refreshHierarchy?.() }} />}
  </main></DashboardLayout>
}

const campusTypes = ['Main', 'Branch', 'City Campus', 'Residential', 'Research', 'Satellite']

const campusFields = [
  ['name', 'Campus Name *', 150], ['code', 'Campus Code *', 50],
  ['campusType', 'Campus Type', 50, 'select'], ['address', 'Address', 255],
  ['city', 'City', 100], ['district', 'District', 100], ['state', 'State', 100],
  ['postalCode', 'Postal Code', 6], ['email', 'Email', 150, 'email'],
  ['phoneNumber', 'Phone Number', 10, 'tel'],
]

function validateCampusValues(fields) {
  const errors = {}
  if (!fields.name || fields.name.length < 2) errors.name = 'Enter a valid campus name (at least 2 characters).'
  if (!fields.code || !/^[A-Za-z0-9_-]{2,50}$/.test(fields.code)) errors.code = 'Campus code must be 2–50 letters, numbers, hyphens, or underscores.'
  if (fields.postalCode && !/^\d{6}$/.test(fields.postalCode)) errors.postalCode = 'Postal code must be 6 digits.'
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) errors.email = 'Enter a valid email address.'
  if (fields.phoneNumber && !/^\d{10}$/.test(fields.phoneNumber)) errors.phoneNumber = 'Phone number must be 10 digits.'
  return errors
}

function CampusDialog({ campus, collegeId, isSuperAdmin, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [values, setValues] = useState(() => Object.fromEntries(campusFields.map(([key]) => [key, campus?.[key] ?? ''])))
  const [pinStatus, setPinStatus] = useState('')

  useEffect(() => {
    const pin = String(values.postalCode || '')
    if (pin === campus?.postalCode || !/^\d{6}$/.test(pin)) return undefined
    let active = true
    const timer = window.setTimeout(async () => {
      setPinStatus('Looking up PIN code…')
      try {
        const location = await lookupIndianPincode(pin)
        if (!active) return
        setValues(current => current.postalCode !== pin ? current : ({
          ...current,
          city: location.city || current.city,
          district: location.district || current.district,
          state: location.state || current.state,
        }))
        setPinStatus('City, district, and state filled automatically.')
      } catch (lookupError) {
        if (active) setPinStatus(lookupError.message || 'Could not find this PIN code. Enter the location manually.')
      }
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [values.postalCode, campus?.postalCode])

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const fields = Object.fromEntries(campusFields.map(([key]) => [key, String(values[key] || '').trim() || null]))
    const nextErrors = validateCampusValues(fields)
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      setError(Object.values(nextErrors)[0])
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload = { ...fields, ...(isSuperAdmin ? { collegeId: Number(collegeId) } : {}), isMainCampus: data.has('isMainCampus') }
      if (campus) await campusApi.update(campus.campusId ?? campus.id, { ...payload, campusInChargeUserId: campus.campusInChargeUserId })
      else await campusApi.create(payload)
      onSaved()
    } catch (reason) {
      setError(reason.status === 403 ? 'Your account does not have permission to save this campus.' : reason.message)
    } finally {
      setBusy(false)
    }
  }
  return <ViewDialog title={campus ? "Edit Campus" : "Add Campus"} onClose={onClose} showExport={false} busy={busy}
    footerContent={<><button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" form="campus-create-form" className="erp-btn erp-btn--primary" disabled={busy}>{busy ? 'Saving…' : campus ? 'Save Changes' : 'Save Campus'}</button></>}>
    <form id="campus-create-form" className="college-campus-form" onSubmit={save} noValidate>
      {error && <p role="alert">{error}</p>}
      {campusFields.map(([key, label, maxLength, type = 'text']) => <label key={key}>
        {label}
        {type === 'select' ? (
          <select name={key} aria-label={label.replace(' *', '')} value={values[key] || ''} onChange={event => {
            setValues(current => ({ ...current, [key]: event.target.value }))
            setFieldErrors(current => ({ ...current, [key]: '' }))
          }}>
            <option value="">Select campus type</option>
            {values.campusType && !campusTypes.includes(values.campusType) && <option>{values.campusType}</option>}
            {campusTypes.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        ) : (
          <input name={key} aria-label={label.replace(' *', '')} type={type} inputMode={key === 'postalCode' || key === 'phoneNumber' ? 'numeric' : undefined}
            maxLength={maxLength} value={values[key] || ''}
            placeholder={key === 'phoneNumber' ? '10-digit mobile / phone' : key === 'postalCode' ? '6-digit PIN code' : key === 'code' ? 'e.g. MAIN-01' : undefined}
            onChange={event => {
              let nextValue = event.target.value
              if (key === 'postalCode') nextValue = nextValue.replace(/\D/g, '').slice(0, 6)
              if (key === 'phoneNumber') nextValue = nextValue.replace(/\D/g, '').slice(0, 10)
              setValues(current => ({ ...current, [key]: nextValue }))
              setFieldErrors(current => ({ ...current, [key]: '' }))
              if (key === 'postalCode') setPinStatus(nextValue.length === 6 ? 'Looking up PIN code…' : '')
            }}
            required={key === 'name' || key === 'code'}
            aria-invalid={Boolean(fieldErrors[key])} />
        )}
        {fieldErrors[key] && <small className="college-campus-field-error" role="alert">{fieldErrors[key]}</small>}
        {key === 'postalCode' && pinStatus && <small className="college-campus-pin-status" role="status">{pinStatus}</small>}
      </label>)}
      <label className="college-campus-main"><input name="isMainCampus" type="checkbox" defaultChecked={Boolean(campus?.isMainCampus)} /> Main campus</label>
    </form>
  </ViewDialog>
}

const campusActive = row => Boolean(row.isActive ?? !['0', 'inactive'].includes(String(row.status).toLowerCase()))
const campusName = row => row.name || row.campusName || row.code

export function CampusManagement() {
  const context = useAcademic()
  const { access, canAction } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const collegeId = String(isSuperAdmin ? context.selectedCollegeId || '' : access?.primaryCollegeId ?? access?.collegeId ?? '')
  return <CampusDirectory key={collegeId} {...{ context, collegeId, isSuperAdmin, canAction }} />
}

function CampusDirectory({ context, collegeId, isSuperAdmin, canAction }) {
  const [editing, setEditing] = useState(null)
  const [candidate, setCandidate] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    if (query.trim() === search) return
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [query, search])
  const [revision, setRevision] = useState(0)
  const [addingFor, setAddingFor] = useState('')
  const [assigning, setAssigning] = useState('')
  const [assignmentCandidate, setAssignmentCandidate] = useState(null)
  const [assignmentNotice, setAssignmentNotice] = useState(null)
  const [result, setResult] = useState(null)
  const requestKey = [collegeId, isSuperAdmin, page, status, search].join(':')
  const channelName = 'campus-directory-' + collegeId
  const refreshDirectory = () => {
    setRevision(value => value + 1)
    if (typeof window.BroadcastChannel === 'function') {
      const channel = new window.BroadcastChannel(channelName)
      channel.postMessage('refresh')
      channel.close()
    }
    context.refreshCampuses?.()
  }
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timeout)
  }, [notice])
  const current = result?.key === requestKey ? result : null
  useEffect(() => {
    if (!collegeId || context.loading || context.error) return
    let active = true
    let loading = false
    let queued = false
    const refresh = async () => {
      if (loading) { queued = true; return }
      loading = true
      try {
        const data = await campusApi.list({
          collegeId, isSuperAdmin, pageNumber: page,
          search: search || undefined, isActive: status ? status === 'active' : undefined,
        })
        if (!active) return
        if (page > 1 && !data.items.length) setPage(page - 1)
        else setResult({ key: requestKey, ...data })
      } catch (reason) {
        if (!active) return
        const error = reason.status === 403 ? 'Your account does not have permission to view campuses.'
          : reason.status === 404 ? 'The campus directory could not be found for the assigned college (HTTP 404).'
          : reason.message || 'Unable to refresh campuses.'
        setResult(previous => previous?.key === requestKey && previous.items && ![401, 403, 404].includes(reason.status)
          ? { ...previous, warning: 'Refresh failed. Showing the last available campus list.' }
          : { key: requestKey, error })
      } finally {
        loading = false
        if (active && queued) { queued = false; refresh() }
      }
    }
    const refreshVisible = () => { if (!document.hidden && !loading) refresh() }
    const channel = typeof window.BroadcastChannel === 'function' ? new window.BroadcastChannel(channelName) : null
    if (channel) channel.onmessage = refresh
    refresh()
    const interval = window.setInterval(refreshVisible, 15000)
    document.addEventListener('visibilitychange', refreshVisible)
    window.addEventListener('focus', refreshVisible)
    return () => {
      active = false
      channel?.close()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshVisible)
      window.removeEventListener('focus', refreshVisible)
    }
  }, [collegeId, isSuperAdmin, page, search, status, requestKey, revision, channelName, context.loading, context.error])
  const canManage = Boolean(collegeId && !context.loading && !context.error && canAction('/college-institution-management', 'edit'))
  const columns = ['Campus Name', 'Code', 'Type', 'Location', 'Contact', 'Status', ...(canManage ? ['Actions'] : [])]
  const changeStatus = async () => {
    if (!candidate || busy || !canManage) return
    setBusy(true)
    setFailure('')
    const restore = !campusActive(candidate)
    try {
      await campusApi.setActive(candidate.campusId ?? candidate.id, restore)
      setNotice(campusName(candidate) + (restore ? ' restored.' : ' deactivated.'))
      setCandidate(null)
      if (status && current?.items.length === 1) setPage(value => Math.max(1, value - 1))
      refreshDirectory()
    } catch (error) {
      setFailure(error.backendMessage || error.message || 'Unable to change campus status.')
    } finally {
      setBusy(false)
    }
  }
  const [assignedCampus, setAssignedCampus] = useState(null)
  const showAssignmentConflict = (original, target) => {
    const source = original.name ? ' to ' + original.name : ' to another campus'
    setAssignmentNotice({
      type: 'error',
      title: 'Cannot assign to multiple campuses',
      message: 'College data is already assigned' + source + '. It cannot also be assigned to ' + campusName(target) + '. No records were moved.',
    })
  }
  const startAssignment = row => {
    if (assignedCampus && String(assignedCampus.id) !== String(row.campusId ?? row.id)) {
      showAssignmentConflict(assignedCampus, row)
      return
    }
    setAssignmentCandidate(row)
  }
  const assignExisting = async row => {
    if (!canManage || assigning || !campusActive(row)) return
    const campusId = row.campusId ?? row.id
    setAssignmentCandidate(null)
    setAssigning(String(campusId))
    try {
      const response = await campusApi.assignExistingData(campusId)
      const result = response?.data ?? response
      const existing = result?.alreadyAssigned
      const originalId = result?.campusId ?? (existing ? assignedCampus?.id : campusId)
      const originalRow = current?.items?.find(item => String(item.campusId ?? item.id) === String(originalId))
      const original = { id: originalId, name: originalRow && campusName(originalRow) }
      if (originalId != null) setAssignedCampus(original)
      saveCampusMode(collegeId, true)
      refreshDirectory()
      if (existing && originalId != null && String(originalId) !== String(campusId)) {
        showAssignmentConflict(original, row)
        return
      }
      setAssignmentNotice(existing
        ? { type: 'info', title: 'Already assigned', message: 'College data was already assigned. No records were moved.' }
        : { type: 'success', title: 'Assignment completed', message: 'Existing college data is now assigned to ' + campusName(row) + '.' })
    } catch (error) {
      setAssignmentNotice({ type: 'error', title: 'Assignment failed', message: error.message || 'Existing data assignment failed.' })
    } finally {
      setAssigning('')
    }
  }
  return <DashboardLayout><main className="college-profile-workspace">
    <div className="college-profile-heading">
      <PageHeader title="Campus Management" subtitle={context.selectedCollege?.name || context.selectedCollege?.collegeName} />
      <Link className="erp-btn erp-btn--secondary" to="/settings"><ArrowLeft size={15} aria-hidden="true" /> Global Settings</Link>
    </div>
    <section className="college-profile-campus-boundary" aria-labelledby="campus-directory">
      <div className="campus-tools">
        <h2 id="campus-directory">Campus Directory</h2>
        <label><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search campuses" placeholder="Search by campus name or code" maxLength={150} value={query} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Campus status" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
        {canManage && <button type="button" className="erp-btn erp-btn--primary" onClick={() => setAddingFor(collegeId)}><Plus size={16} aria-hidden="true" /> Add Campus</button>}
      </div>
      {current?.warning && <p role="alert">{current.warning}</p>}
      {notice && <p role="status" className="campus-notice">{notice}</p>}
      {context.loading ? <AsyncState status="loading" title="Loading college context…" />
        : context.error ? <AsyncState status="error" message={context.error} onRetry={context.refreshHierarchy} />
        : !collegeId ? <p>Select an authorized college to view campuses.</p>
        : current?.error ? <AsyncState status="error" message={current.error} onRetry={() => setRevision(value => value + 1)} />
        : <div className="table-scroll">
          <table className="campus-directory-table" aria-labelledby="campus-directory">
            <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {!current?.items.length && <tr><td colSpan={columns.length}>{current ? 'No campuses found.' : 'Loading campuses…'}</td></tr>}
              {current?.items.map(row => <tr key={row.campusId ?? row.id ?? row.code}>
                <td><strong>{campusName(row)}</strong>{row.isMainCampus && <small>Main campus</small>}</td>
                <td><code>{row.code ?? row.campusCode ?? '—'}</code></td>
                <td>{row.campusType || '—'}</td>
                <td>{[row.city, row.state].filter(Boolean).join(', ') || row.address || '—'}</td>
                <td>{row.email || row.phoneNumber || '—'}{row.email && row.phoneNumber && <small>{row.phoneNumber}</small>}</td>
                <td><span className="campus-status" data-active={campusActive(row)}>{campusActive(row) ? 'Active' : 'Inactive'}</span></td>
                {canManage && <td><div className="campus-row-actions">
                  {campusActive(row) && <button type="button" className="campus-assign"
                    aria-label={'Assign to Campus: ' + campusName(row)}
                    title={'Assign existing college data to ' + campusName(row)}
                    disabled={Boolean(assigning)} onClick={() => startAssignment(row)}>
                    {assigning === String(row.campusId ?? row.id) ? 'Assigning...' : 'Assign to Campus'}
                  </button>}
                  <button type="button" title="Edit campus" aria-label={'Edit ' + campusName(row)} onClick={() => setEditing({ ...row, name: campusName(row), code: row.code ?? row.campusCode })}><Pencil size={16} /></button>
                  <button type="button" className={campusActive(row) ? 'campus-remove' : ''} title={campusActive(row) ? 'Delete campus (deactivate)' : 'Restore campus'} aria-label={(campusActive(row) ? 'Delete ' : 'Restore ') + campusName(row)} onClick={() => { setFailure(''); setCandidate(row) }}>
                    {campusActive(row) ? <Trash2 size={16} /> : <RotateCcw size={16} />}
                  </button>
                </div></td>}
              </tr>)}
            </tbody>
          </table>
          </div>}
      {(page > 1 || current?.hasNext) && <div className="college-campus-pagination">
        <button type="button" className="erp-btn erp-btn--secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!current?.hasNext} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </section>
    {canManage && candidate && <ViewDialog title={campusActive(candidate) ? 'Delete campus?' : 'Restore campus?'} maxWidth="460px" busy={busy} showExport={false} onClose={() => setCandidate(null)}
      footerContent={<><button className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setCandidate(null)}>Cancel</button>
        <button className={campusActive(candidate) ? 'erp-btn campus-danger' : 'erp-btn erp-btn--primary'} disabled={busy} onClick={changeStatus}>{busy ? 'Saving…' : campusActive(candidate) ? 'Deactivate campus' : 'Restore campus'}</button></>}>
      <p><strong>{campusName(candidate)}</strong> {campusActive(candidate) ? 'will become inactive. Its records will be kept, and you can restore it from the inactive list.' : 'will be available for selection again.'}</p>
      {failure && <p role="alert">{failure}</p>}
    </ViewDialog>}
    {canManage && (editing || addingFor === collegeId) && <CampusDialog campus={editing} collegeId={collegeId} isSuperAdmin={isSuperAdmin}
      onClose={() => { setAddingFor(''); setEditing(null) }} onSaved={() => {
        setNotice(editing ? 'Campus updated.' : 'Campus added.')
        setAddingFor('')
        setEditing(null)
        if (!editing) { setPage(1); setQuery(''); setSearch(''); setStatus('') }
        refreshDirectory()
      }} />}
    {assignmentCandidate && <div className="college-profile-modal-backdrop" role="presentation">
      <section className="college-profile-modal" role="dialog" aria-modal="true" aria-labelledby="assign-campus-title">
        <div className="college-profile-modal__header">
          <h2 id="assign-campus-title">Assign existing college data?</h2>
          <button type="button" className="college-profile-modal__close" aria-label="Close" onClick={() => setAssignmentCandidate(null)}>×</button>
        </div>
        <div className="college-profile-modal__body">
          <p>Assign all existing operational data to <strong>{assignmentCandidate.name ?? assignmentCandidate.campusName ?? 'this campus'}</strong>?</p>
          <p className="college-profile-modal__warning">This is a one-time operation. If the college has already assigned its data, no records will move. Otherwise, students, faculty, fees, attendance, exams, and related records will be assigned to this campus. New campuses remain empty.</p>
        </div>
        <div className="college-profile-modal__actions">
          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setAssignmentCandidate(null)}>Cancel</button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => assignExisting(assignmentCandidate)}>Assign existing data</button>
        </div>
      </section>
    </div>}
    {assignmentNotice && <div className="college-profile-modal-backdrop" role="presentation">
      <section className="college-profile-modal college-profile-modal--notice" role="alertdialog" aria-modal="true" aria-labelledby="assignment-notice-title">
        <h2 id="assignment-notice-title" className={assignmentNotice.type === 'error' ? 'campus-assignment-error' : undefined}>{assignmentNotice.title}</h2>
        <p>{assignmentNotice.message}</p>
        <div className="college-profile-modal__actions"><button autoFocus type="button" className="erp-btn erp-btn--primary" onClick={() => setAssignmentNotice(null)}>{assignmentNotice.type === 'error' ? 'OK' : 'Continue'}</button></div>
      </section>
    </div>}
  </main></DashboardLayout>
}
