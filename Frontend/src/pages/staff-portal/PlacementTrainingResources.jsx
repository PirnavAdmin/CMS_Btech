import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiBookOpen, FiCheck, FiEdit2, FiExternalLink, FiFileText, FiPlus, FiRefreshCw, FiSearch, FiTrash2, FiUpload, FiX } from 'react-icons/fi'
import { placementTrainingResourcesApi } from '../../api/apiEndpoints.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import * as placementApi from '../../services/scopedModulesService.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import './placement-training-resources.css'

const types = [
  ['PREVIOUS_QUESTION_PAPER', 'Previous Question Paper'], ['APTITUDE', 'Aptitude'], ['CODING', 'Coding'],
  ['INTERVIEW_QUESTIONS', 'Interview Questions'], ['TRAINING_VIDEO', 'Training Video'], ['OTHER', 'Other'],
]
const visibilities = [
  ['ALL_STUDENTS', 'All students'], ['ELIGIBLE_BRANCHES', 'Eligible branches'], ['APPLIED_STUDENTS', 'Applied students'],
]
const maxFileBytes = 10 * 1024 * 1024
const allowedExt = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'])
const text = value => value == null || value === '' ? '—' : String(value)
const rowsFrom = response => {
  const value = response?.data ?? response
  const rows = Array.isArray(value) ? value : value?.items ?? value?.records ?? value?.rows ?? []
  return rows.map(row => Object.fromEntries(Object.entries(row || {}).map(([key, item]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), item])))
}
const displayType = value => types.find(([key]) => key === value)?.[1] || value
const formatDate = value => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const blankForm = () => ({ title: '', companyId: '', driveId: '', jobRole: '', type: 'PREVIOUS_QUESTION_PAPER', description: '', visibility: 'ALL_STUDENTS', link: '', file: null })

export default function PlacementTrainingResources() {
  const { selectedCollegeId: collegeId } = useAcademic()
  const { canAction } = useScreenAccess()
  const canCreate = canAction('/placement', 'create')
  const canEdit = canAction('/placement', 'edit')
  const canDelete = canAction('/placement', 'delete')
  const [companies, setCompanies] = useState([])
  const [drives, setDrives] = useState([])
  const [resources, setResources] = useState([])
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(null)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    if (isPortalPreview()) {
      setLoading(false)
      setError('')
      setCompanies([{ id: 3201, companyId: 3201, name: 'Aster Technologies', companyName: 'Aster Technologies' }, { id: 3202, companyId: 3202, name: 'Northstar Systems', companyName: 'Northstar Systems' }])
      setDrives([{ id: 3101, driveId: 3101, companyId: 3201, companyName: 'Aster Technologies', driveName: 'Graduate Engineer Hiring', jobTitle: 'Graduate Engineer Trainee' }])
      setResources([
        { resourceId: 3501, title: 'Graduate Engineer aptitude practice', companyId: 3201, companyName: 'Aster Technologies', driveId: 3101, driveName: 'Graduate Engineer Hiring', jobRole: 'Graduate Engineer Trainee', type: 'APTITUDE', visibility: 'ELIGIBLE_BRANCHES', description: 'Quantitative aptitude and logical reasoning practice set.', link: 'https://example.edu/placement/aptitude-practice', status: 'PUBLISHED' },
        { resourceId: 3502, title: 'Technical interview preparation', companyId: 3202, companyName: 'Northstar Systems', driveName: 'Company resource', jobRole: 'Associate Developer', type: 'INTERVIEW_QUESTIONS', visibility: 'ALL_STUDENTS', description: 'Sample technical topics for student interview preparation.', link: 'https://example.edu/placement/interview-prep', status: 'DRAFT' },
      ].filter(row => (!companyFilter || String(row.companyId) === String(companyFilter)) && (!typeFilter || row.type === typeFilter) && (!statusFilter || row.status === statusFilter) && `${row.title} ${row.companyName} ${row.jobRole}`.toLowerCase().includes(search.trim().toLowerCase())))
      return
    }
    if (!collegeId) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const [companyResult, driveResult, resourceResult] = await Promise.allSettled([
        placementApi.call('placements/companies', { query: { collegeId } }),
        placementApi.list('placements/drives', { collegeId }),
        placementTrainingResourcesApi.list({ companyId: companyFilter || undefined, type: typeFilter || undefined, status: statusFilter || undefined, search: search.trim() || undefined }),
      ])
      setCompanies(companyResult.status === 'fulfilled'
        ? rowsFrom(companyResult.value).map(row => ({ ...row, id: row.companyId ?? row.id, name: row.companyName || row.name })) : [])
      setDrives(driveResult.status === 'fulfilled'
        ? driveResult.value.filter(row => String(row.collegeId) === String(collegeId)).map(row => ({ ...row, id: row.driveId ?? row.id, companyName: row.companyName || row.company })) : [])
      if (resourceResult.status === 'rejected') throw resourceResult.reason
      setResources(Array.isArray(resourceResult.value) ? resourceResult.value : [])
    } catch (reason) {
      setError(reason?.message || 'Training resources could not be loaded.')
    } finally { setLoading(false) }
  }, [collegeId, companyFilter, typeFilter, statusFilter, search])

  useEffect(() => { load() }, [load])
  useEffect(() => { if (!notice) return undefined; const timer = window.setTimeout(() => setNotice(''), 3500); return () => window.clearTimeout(timer) }, [notice])

  const visibleDrives = useMemo(() => drives.filter(drive => !form?.companyId || String(drive.companyId) === String(form.companyId)), [drives, form?.companyId])
  const selectedDrive = visibleDrives.find(drive => String(drive.driveId ?? drive.id) === String(form?.driveId))
  const startCreate = () => { setForm(blankForm()); setFormError('') }
  const startEdit = row => {
    setForm({ title: row.title || '', companyId: String(row.companyId || ''), driveId: row.driveId ? String(row.driveId) : '',
      jobRole: row.jobRole || '', type: row.type || 'OTHER', description: row.description || '',
      visibility: row.visibility || 'ALL_STUDENTS', link: row.link || '', file: null, resourceId: row.resourceId })
    setFormError('')
  }
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const submit = async event => {
    event.preventDefault()
    if (!form || saving) return
    setFormError('')
    const fileName = form.file?.name || ''
    const extension = fileName.includes('.') ? `.${fileName.split('.').pop().toLowerCase()}` : ''
    if (!form.title.trim() || !form.companyId || !form.type) { setFormError('Title, company, and type are required.'); return }
    if (!form.file && !form.link.trim() && !form.resourceId) { setFormError('Add a file or a link.'); return }
    if (form.visibility !== 'ALL_STUDENTS' && !form.driveId) { setFormError('Choose a drive for eligible-branch or applied-student visibility.'); return }
    if (form.link.trim()) {
      try { const url = new URL(form.link.trim()); if (!['http:', 'https:'].includes(url.protocol)) throw new Error() }
      catch { setFormError('Enter a valid HTTP or HTTPS link.'); return }
    }
    if (form.file && (!allowedExt.has(extension) || form.file.size <= 0 || form.file.size > maxFileBytes)) {
      setFormError('Choose a non-empty PDF, JPG, PNG, DOC, or DOCX file no larger than 10 MB.'); return
    }
    const body = new FormData()
    body.append('title', form.title.trim())
    body.append('companyId', form.companyId)
    if (form.driveId) body.append('driveId', form.driveId)
    body.append('jobRole', form.jobRole.trim())
    body.append('type', form.type)
    body.append('description', form.description.trim())
    body.append('visibility', form.visibility)
    body.append('link', form.link.trim())
    if (form.file) body.append('file', form.file)
    setSaving(true)
    try {
      if (form.resourceId) await placementTrainingResourcesApi.update(form.resourceId, body)
      else await placementTrainingResourcesApi.create(body)
      setForm(null); setNotice(form.resourceId ? 'Resource updated.' : 'Resource saved as a draft.')
      await load()
    } catch (reason) { setFormError(reason?.message || 'Resource could not be saved.') }
    finally { setSaving(false) }
  }

  const runAction = async (row, action) => {
    setError('')
    try {
      if (action === 'delete') {
        if (!window.confirm(`Delete “${row.title}”? This removes it from student access.`)) return
        await placementTrainingResourcesApi.delete(row.resourceId)
        setNotice('Resource deleted.')
      } else if (action === 'publish') {
        await placementTrainingResourcesApi.publish(row.resourceId)
        setNotice('Resource published. Students who match its visibility have been notified.')
      } else {
        await placementTrainingResourcesApi.unpublish(row.resourceId)
        setNotice('Resource unpublished.')
      }
      await load()
    } catch (reason) { setError(reason?.message || 'That action could not be completed.') }
  }

  return <main className="ptr-admin">
    <header className="ptr-admin__heading">
      <div><p className="ptr-admin__eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p><h1>Training &amp; Resources</h1><p>Publish company materials and make them available to students.</p></div>
      {canCreate && <button type="button" className="sl-primary pc-button pc-button--primary" onClick={startCreate}><FiPlus /> Add resource</button>}
    </header>

    {notice && <p className="ptr-admin__notice" role="status"><FiCheck />{notice}</p>}
    {error && <p className="ptr-admin__error" role="alert">{error}</p>}

    <section className="ptr-admin__filters" aria-label="Filter training resources">
      <label><FiSearch aria-hidden="true" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search title, company, or role" /></label>
      <select aria-label="Filter by company" value={companyFilter} onChange={event => setCompanyFilter(event.target.value)}><option value="">All companies</option>{companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</select>
      <select aria-label="Filter by type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">All types</option>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="UNPUBLISHED">Unpublished</option></select>
      <button type="button" className="pc-button" onClick={load} disabled={loading}><FiRefreshCw /> Refresh</button>
    </section>

    <section className="ptr-admin__table-wrap" aria-label="Training resources">
      <PaginatedTableRows rows={resources} recordLabel="resources">
      <table><thead><tr><th>Title</th><th>Company / Drive</th><th>Type</th><th>Visibility</th><th>Content</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{resources.map(row => <tr key={row.resourceId}>
          <td><strong>{row.title}</strong>{row.jobRole && <small>{row.jobRole}</small>}</td>
          <td><strong>{text(row.companyName)}</strong><small>{row.driveName || 'Company resource'}</small></td>
          <td>{displayType(row.type)}</td><td>{visibilities.find(([value]) => value === row.visibility)?.[1] || row.visibility}</td>
          <td>{row.fileName ? <span><FiFileText /> {row.fileName}</span> : row.link ? <a href={row.link} target="_blank" rel="noreferrer"><FiExternalLink /> Open link</a> : '—'}</td>
          <td><span className={`ptr-admin__status is-${String(row.status || '').toLowerCase()}`}>{text(row.status)}</span></td>
          <td className="ptr-admin__actions">
            {canEdit && <button type="button" className="pc-button" onClick={() => startEdit(row)} aria-label={`Edit ${row.title}`}><FiEdit2 /></button>}
            {canEdit && row.status !== 'PUBLISHED' && <button type="button" className="pc-button pc-button--primary" onClick={() => runAction(row, 'publish')}>Publish</button>}
            {canEdit && row.status === 'PUBLISHED' && <button type="button" className="pc-button" onClick={() => runAction(row, 'unpublish')}>Unpublish</button>}
            {canDelete && <button type="button" className="pc-button ptr-admin__delete" onClick={() => runAction(row, 'delete')} aria-label={`Delete ${row.title}`}><FiTrash2 /></button>}
          </td>
        </tr>)}
        {!loading && !error && resources.length === 0 && <tr data-pagination-empty><td colSpan="7" className="ptr-admin__empty"><FiBookOpen /><strong>No resources yet</strong><span>Add a company resource or change the filters.</span></td></tr>}
        {loading && <tr data-pagination-empty><td colSpan="7" className="ptr-admin__empty">Loading training resources…</td></tr>}
        </tbody>
      </table>
      </PaginatedTableRows>
    </section>

    {form && <div className="ptr-admin__overlay" role="presentation" onClick={() => !saving && setForm(null)}><section className="ptr-admin__dialog" role="dialog" aria-modal="true" aria-labelledby="ptr-admin-form-title" onClick={event => event.stopPropagation()}>
      <header><div><h2 id="ptr-admin-form-title">{form.resourceId ? 'Edit resource' : 'Add training resource'}</h2><p>Students can access content after you publish it.</p></div><button className="pc-button" type="button" aria-label="Close" onClick={() => !saving && setForm(null)}><FiX /></button></header>
      {formError && <p className="ptr-admin__error" role="alert">{formError}</p>}
      <form onSubmit={submit}>
        <label>Title *<input required maxLength="200" value={form.title} onChange={event => set('title', event.target.value)} /></label>
        <label>Company *<select required value={form.companyId} onChange={event => setForm(current => ({ ...current, companyId: event.target.value, driveId: '', jobRole: '' }))}><option value="">Select company</option>{companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
        <label>Drive (optional)<select value={form.driveId} onChange={event => setForm(current => { const drive = drives.find(item => String(item.driveId ?? item.id) === event.target.value); return { ...current, driveId: event.target.value, jobRole: drive?.jobTitle || current.jobRole } })}><option value="">Company-level resource</option>{visibleDrives.map(drive => <option key={drive.driveId ?? drive.id} value={drive.driveId ?? drive.id}>{drive.driveName} · {drive.jobTitle}</option>)}</select></label>
        <label>Job role<input maxLength="150" value={form.jobRole} onChange={event => set('jobRole', event.target.value)} /></label>
        <label>Type *<select required value={form.type} onChange={event => set('type', event.target.value)}>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Visibility *<select required value={form.visibility} onChange={event => set('visibility', event.target.value)}>{visibilities.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {form.visibility !== 'ALL_STUDENTS' && <p className="ptr-admin__hint">{form.visibility === 'ELIGIBLE_BRANCHES' ? 'Visible only to eligible students in the selected drive and future drives from this company.' : 'Visible only to students who applied to the selected drive or a future drive from this company.'}</p>}
        <label className="ptr-admin__wide">Description<textarea rows="3" maxLength="10000" value={form.description} onChange={event => set('description', event.target.value)} /></label>
        <label className="ptr-admin__wide">Link (optional)<input type="url" maxLength="2000" value={form.link} onChange={event => set('link', event.target.value)} placeholder="https://…" /></label>
        <label className="ptr-admin__wide">File (optional)<input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,application/pdf,image/jpeg,image/png,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={event => set('file', event.target.files?.[0] || null)} /><small>PDF, JPG, PNG, DOC, or DOCX; 10 MB maximum. Training videos should be added as links.</small></label>
        <footer><button className="pc-button" type="button" disabled={saving} onClick={() => setForm(null)}>Cancel</button><button className="sl-primary pc-button pc-button--primary" type="submit" disabled={saving}><FiUpload />{saving ? 'Saving…' : form.resourceId ? 'Save changes' : 'Save draft'}</button></footer>
      </form>
    </section></div>}
  </main>
}
