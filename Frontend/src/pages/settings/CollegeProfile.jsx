import { campusApi } from '../../api/apiEndpoints.js'
import ViewDialog from '../../components/ViewDialog.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Building2, Pencil } from 'lucide-react'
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

function CampusFormDialog({ collegeId, isSuperAdmin, initialCampus = null, onClose, onSaved }) {
  const isEdit = Boolean(initialCampus)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [values, setValues] = useState(() => Object.fromEntries(campusFields.map(([key]) => [
    key,
    initialCampus ? String(initialCampus[key] ?? (key === 'name' ? initialCampus.campusName : key === 'code' ? initialCampus.campusCode : '') ?? '') : '',
  ])))
  const [isMainCampus, setIsMainCampus] = useState(() => Boolean(initialCampus?.isMainCampus))
  const [pinStatus, setPinStatus] = useState('')

  useEffect(() => {
    const pin = String(values.postalCode || '')
    if (!/^\d{6}$/.test(pin) || (isEdit && pin === String(initialCampus?.postalCode || ''))) return undefined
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
  }, [values.postalCode, isEdit, initialCampus?.postalCode])

  async function save(event) {
    event.preventDefault()
    if (busy) return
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
      const payload = { ...fields, ...(isSuperAdmin ? { collegeId: Number(collegeId) } : {}), isMainCampus }
      if (isEdit) {
        await campusApi.update(initialCampus.campusId ?? initialCampus.id, payload)
      } else {
        await campusApi.create(payload)
      }
      onSaved()
    } catch (reason) {
      setError(reason.status === 403 ? `Your account does not have permission to ${isEdit ? 'edit' : 'add'} a campus.` : reason.message)
    } finally {
      setBusy(false)
    }
  }
  return <ViewDialog title={isEdit ? 'Edit Campus' : 'Add Campus'} onClose={onClose} showExport={false} busy={busy}
    footerContent={<><button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" form="campus-create-form" className="erp-btn erp-btn--primary" disabled={busy}>{busy ? 'Saving…' : isEdit ? 'Save Changes' : 'Save Campus'}</button></>}>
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
      <label className="college-campus-main"><input name="isMainCampus" type="checkbox" checked={isMainCampus} onChange={e => setIsMainCampus(e.target.checked)} /> Main campus</label>
    </form>
  </ViewDialog>
}

export function CampusManagement() {
  const context = useAcademic()
  const { access, canAction } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const collegeId = String(isSuperAdmin ? context.selectedCollegeId || '' : access?.primaryCollegeId ?? access?.collegeId ?? '')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [addingFor, setAddingFor] = useState('')
  const [editingCampus, setEditingCampus] = useState(null)
  const [togglingId, setTogglingId] = useState('')
  const [assigning, setAssigning] = useState('')
  const [assignmentCandidate, setAssignmentCandidate] = useState(null)
  const [assignmentNotice, setAssignmentNotice] = useState(null)
  const [result, setResult] = useState(null)
  const requestKey = [collegeId, isSuperAdmin, page, revision].join(':')
  const current = result?.key === requestKey ? result : null
  useEffect(() => {
    if (!collegeId || context.loading || context.error) return
    let active = true
    campusApi.list({ collegeId, isSuperAdmin, pageNumber: page }).then(data => {
      if (active) setResult({ key: requestKey, ...data })
    }).catch(reason => {
      if (!active) return
      const error = reason.status === 403 ? 'Your account does not have permission to view campuses.'
        : reason.status === 404 ? 'The campus directory could not be found for the assigned college (HTTP 404).'
        : reason.message
      setResult({ key: requestKey, error })
    })
    return () => { active = false }
  }, [collegeId, isSuperAdmin, page, requestKey, context.loading, context.error])
  const canAdd = Boolean(collegeId && !context.loading && !context.error && canAction('/college-institution-management', 'edit'))
  const columns = canAdd
    ? ['Campus Name', 'Code', 'Type', 'Location', 'Contact', 'Status', 'Actions']
    : ['Campus Name', 'Code', 'Type', 'Location', 'Contact', 'Status']
  const toggleCampusStatus = async row => {
    const campusId = row.campusId ?? row.id
    const currentActive = row.isActive == null ? String(row.status || '').toLowerCase() === 'active' : Boolean(row.isActive)
    setTogglingId(String(campusId))
    try {
      await campusApi.updateStatus(campusId, !currentActive)
      setRevision(value => value + 1)
      context.refreshCampuses?.()
    } catch (error) {
      setAssignmentNotice({ type: 'error', title: 'Status update failed', message: error.message || 'Could not update campus status.' })
    } finally {
      setTogglingId('')
    }
  }
  const assignExisting = async row => {
    const campusId = row.campusId ?? row.id
    setAssignmentCandidate(null)
    setAssigning(String(campusId))
    try {
      await campusApi.assignExistingData(campusId)
      saveCampusMode(collegeId, true)
      context.refreshCampuses?.()
      setAssignmentNotice({ type: 'success', title: 'Assignment completed', message: 'Existing college data is now assigned to this campus. Campus mode is active.' })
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
      <div className="college-profile-heading">
        <h2 id="campus-directory">Campus Directory</h2>
        {canAdd && <button type="button" className="erp-btn erp-btn--primary" onClick={() => setAddingFor(collegeId)}>Add Campus</button>}
      </div>
      {context.loading ? <AsyncState status="loading" title="Loading college context…" />
        : context.error ? <AsyncState status="error" message={context.error} onRetry={context.refreshHierarchy} />
        : !collegeId ? <p>Select an authorized college to view campuses.</p>
        : current?.error ? <AsyncState status="error" message={current.error} onRetry={() => setRevision(value => value + 1)} />
        : <div className="table-scroll">
          <table aria-labelledby="campus-directory">
            <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {!current?.items.length && <tr><td colSpan={columns.length}>{current ? 'No campuses found.' : 'Loading campuses…'}</td></tr>}
              {current?.items.map(row => <tr key={row.campusId ?? row.id ?? row.code}>
                <td>{row.name ?? row.campusName ?? '—'}{row.isMainCampus === true && <small> · Main campus</small>}</td>
                <td>{row.code ?? row.campusCode ?? '—'}</td>
                <td>{row.campusType || '—'}</td>
                <td>{[row.city, row.state].filter(Boolean).join(', ') || row.address || '—'}</td>
                <td>{row.email || row.phoneNumber || '—'}</td>
                <td>{row.isActive == null ? row.status ?? '—' : row.isActive ? 'Active' : 'Inactive'}</td>
                {canAdd && <td>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setEditingCampus(row)}>Edit</button>
                    <button
                      type="button"
                      className="erp-btn erp-btn--secondary"
                      disabled={togglingId === String(row.campusId ?? row.id)}
                      onClick={() => toggleCampusStatus(row)}
                    >
                      {togglingId === String(row.campusId ?? row.id) ? 'Updating…' : (row.isActive == null ? String(row.status || '').toLowerCase() === 'active' : Boolean(row.isActive)) ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </td>}
              </tr>)}
            </tbody>
          </table>
          {canAdd && current?.items?.length > 0 && <div className="college-campus-assignment-actions">
            <strong>Assign Existing College Data</strong>
            <p>Select one campus to receive the existing college operational data. This is a one-time operation.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
              {current.items.map(row => {
                const id = String(row.campusId ?? row.id)
                return <button key={id} type="button" className="erp-btn erp-btn--secondary" onClick={() => setAssignmentCandidate(row)} disabled={Boolean(assigning)}>
                  {assigning === id ? 'Assigning…' : `Assign to ${row.name ?? row.campusName ?? id}`}
                </button>
              })}
            </div>
          </div>}
        </div>}
      {(page > 1 || current?.hasNext) && <div className="college-campus-pagination">
        <button type="button" className="erp-btn erp-btn--secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!current?.hasNext} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </section>
    {canAdd && (addingFor === collegeId || editingCampus) && <CampusFormDialog collegeId={collegeId} isSuperAdmin={isSuperAdmin} initialCampus={editingCampus}
      onClose={() => { setAddingFor(''); setEditingCampus(null) }} onSaved={() => {
        setAddingFor('')
        setEditingCampus(null)
        setPage(1)
        setRevision(value => value + 1)
        context.refreshCampuses?.()
      }} />}
    {assignmentCandidate && <div className="college-profile-modal-backdrop" role="presentation">
      <section className="college-profile-modal" role="dialog" aria-modal="true" aria-labelledby="assign-campus-title">
        <div className="college-profile-modal__header">
          <h2 id="assign-campus-title">Assign existing college data?</h2>
          <button type="button" className="college-profile-modal__close" aria-label="Close" onClick={() => setAssignmentCandidate(null)}>×</button>
        </div>
        <div className="college-profile-modal__body">
          <p>Assign all existing operational data to <strong>{assignmentCandidate.name ?? assignmentCandidate.campusName ?? 'this campus'}</strong>?</p>
          <p className="college-profile-modal__warning">This is a one-time operation. Students, faculty, fees, attendance, exams, and related records will be assigned to this campus. New campuses remain empty.</p>
        </div>
        <div className="college-profile-modal__actions">
          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setAssignmentCandidate(null)}>Cancel</button>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => assignExisting(assignmentCandidate)}>Assign existing data</button>
        </div>
      </section>
    </div>}
    {assignmentNotice && <div className="college-profile-modal-backdrop" role="presentation">
      <section className="college-profile-modal college-profile-modal--notice" role="alertdialog" aria-modal="true" aria-labelledby="assignment-notice-title">
        <h2 id="assignment-notice-title">{assignmentNotice.title}</h2>
        <p>{assignmentNotice.message}</p>
        <div className="college-profile-modal__actions"><button type="button" className="erp-btn erp-btn--primary" onClick={() => setAssignmentNotice(null)}>Continue</button></div>
      </section>
    </div>}
  </main></DashboardLayout>
}
