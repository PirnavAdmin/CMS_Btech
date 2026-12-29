import { useScreenAccess } from '../../auth/ScreenAccess'
import PageHeader from '../../components/PageHeader'
import ViewDialog from '../../components/ViewDialog'
import { Navigate } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout'
import { useAcademic } from '../../context/AcademicContext'
import { selectedCollegeId as currentCollegeId } from '../../utils/collegeScope'
import { getUserRole, getUserRoleDisplayName } from '../../auth/auth'
import { showToast } from '../../utils/toast'
import { backendWorkflow, loadBackendWorkflow } from '../../services/timetable/timetableBackendWorkflow'
import { resolveMyFaculty, updateWeeklyRequirement } from '../../services/timetable/timetableWorkflowService'
import { academicLevel, decorateEntries, scopeSections, contextOptions, changeContext, hierarchy, publishedForFaculty, availableSlots } from '../../services/timetable/timetableDomain'
import { same, DAYS, active, conflictsFor, conflictPairs, matchesScope, overlaps, timeMinutes, key, eligibleSubjects, eligibleFaculty } from '../../utils/timetableUtils'
import { roomOptions, localDate, schedulingIssues, subjectRequirements, planningErrors, suitableRoom, isLabSubject, entryPlanningErrors, WEEKDAYS } from '../../utils/timetablePlanner'
import { FiClock, FiUsers, FiCheckCircle, FiAlertTriangle, FiLayers, FiBookOpen, FiClipboard, FiUserCheck, FiHome, FiGrid, FiPlus, FiCalendar, FiChevronLeft, FiChevronRight, FiArrowUpRight, FiMapPin, FiCoffee, FiSearch, FiTarget } from 'react-icons/fi'
import { useId, useMemo, useState, useEffect, useRef } from 'react'
import ExportMenu, { PrintDetailsButton } from '../../components/ExportMenu'
import { exportToExcelXml } from '../../utils/exportUtils'
import { dailyPeriods, DAILY_PERIOD_SETUP, isTeachingPeriod, periodLabel, periodType, periodSessions, recommendDailyPeriods } from '../../utils/timetablePeriods'
import EmptyState from '../../components/EmptyState'
import SearchableSelect from '../../components/SearchableSelect'
import TimetableScheduleAnalysis from './TimetableScheduleAnalysis'
import './TimetableManagement.css'

// TimetableManagement

export default function TimetableManagement() {
  const { canAction } = useScreenAccess()
  const canManage = canAction('/timetable','create') || canAction('/timetable','edit')
  const { selectedCollegeId, selectedAcademicYearId, currentAcademicYear, selectedCollege, selectedCampus, loading: contextLoading } = useAcademic()
  const activeAcademicYearId = selectedAcademicYearId || currentAcademicYear?.id || currentAcademicYear?.academicYearId
  const role = getUserRole()
  const hodAdmin = role === 'staff' && /\bHOD\b|head\s+of\s+department|department\s+head/i.test(getUserRoleDisplayName())
  const admin = role === 'admin' || hodAdmin
  const [tab, setTab] = useState(admin ? 'dashboard' : 'faculty'), [data, setData] = useState(null)
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [refreshPending, setRefreshPending] = useState(false)
  const mutationLock = useRef(false)
  const [setupDirty, setSetupDirty] = useState(false)
  const [discardRequest, setDiscardRequest] = useState(null)
  const overviewRef = useRef(null)
  const focusOverview = useRef(false)
  const loadRevision = useRef(0)
  const [reloadAttempt,setReloadAttempt] = useState(0)
  const [initial, setInitial] = useState(null), [builderKey, setBuilderKey] = useState(0), [facultyId, setFacultyId] = useState(''), [facultyDrawer, setFacultyDrawer] = useState(''), [facultyError, setFacultyError] = useState('')
  const refresh = async () => {
    const revision = ++loadRevision.current
    const collegeId = currentCollegeId()
    const live = await loadBackendWorkflow()
    if (revision === loadRevision.current && collegeId === currentCollegeId()) setData(live)
    return live
  }
  useEffect(() => {
    loadRevision.current += 1
    setSetupDirty(false)
    setDiscardRequest(null)
    setData(null); setError(''); setLoading(true); setRefreshPending(false)
    setTab(admin ? 'dashboard' : 'faculty'); setInitial(null); setBuilderKey(value => value + 1); setFacultyId(''); setFacultyDrawer(''); setFacultyError('')
    if (contextLoading) return
    if (!admin && role !== 'faculty') return
    let cancelled = false
    Promise.resolve().then(refresh).then(async live => {
      if (role === 'faculty') {
        try { const id = await resolveMyFaculty(live.sources); if (!cancelled) setFacultyId(id) }
        catch (reason) { if (!cancelled) setFacultyError(reason.message) }
      }
    }).catch(reason => { if (!cancelled) { setError(reason.message); showToast(reason.message, 'error') } }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [role, admin, selectedCollegeId, selectedAcademicYearId, contextLoading, reloadAttempt])
  useEffect(() => {
    if (tab !== 'dashboard' || !focusOverview.current) return
    focusOverview.current = false
    overviewRef.current?.focus()
  }, [tab])
  useEffect(() => {
    if (!setupDirty) return
    const warn = event => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [setupDirty])
  const mutate = async (action, successMessage = 'Timetable saved.') => {
    if (!canManage) throw new Error('You do not have permission to change timetables.')
    if (mutationLock.current || refreshPending) throw new Error('Finish the pending timetable refresh before another change.')
    mutationLock.current=true;setBusy(true);setError('')
    let committed=false
    try {const result=await action();committed=true;await refresh();showToast(successMessage,'success');return result || true}
    catch (reason) {
      if (committed) {
        setRefreshPending(true)
        reason.committed = true
        setError('The timetable change was saved, but refresh failed. Retry refresh before another change. ' + reason.message)
      } else {
        try { await refresh() } catch { setRefreshPending(true) }
        const message = reason.message?.startsWith('Generation cancelled for all selected sections.')
          ? 'Timetable generation cancelled. Review the scheduling requirements and try again.'
          : reason.message
        setError(message)
        showToast(message, 'error')
      }
      throw reason
    }
    finally {mutationLock.current=false;setBusy(false)}
  }
  const retrySavedRefresh = async () => {
    if(mutationLock.current)return
    mutationLock.current=true;setBusy(true)
    try{await refresh();setRefreshPending(false);setError('')}catch(reason){setError('Saved timetable refresh failed. '+reason.message)}finally{mutationLock.current=false;setBusy(false)}
  }
  const run = async (action, successMessage) => { try { return await mutate(action, successMessage) } catch { return null } }
  const validate = async tables => {
    setBusy(true); setError('')
    try { const issues = await backendWorkflow.validate(tables); const blocking = issues.filter(issue => issue.blocking !== false).length; showToast(blocking ? `Validation found ${blocking} blocking issue(s).` : issues.length ? `Validation passed with ${issues.length} warning(s).` : 'Validation passed.', blocking ? 'warning' : issues.length ? 'warning' : 'success'); return issues }
    catch (reason) { setError(reason.message); showToast(reason.message, 'error'); return null }
    finally { setBusy(false) }
  }
  if (!admin && role !== 'faculty') return <Navigate to="/unauthorized" replace />
  const sources = data?.sources
  const tables = data?.tables || []
  const entries = data ? decorateEntries(data.backend, sources) : []
  const completeExit = ({ kind, context }) => {
    setDiscardRequest(null)
    setSetupDirty(false)
    if (kind === 'overview') {
      focusOverview.current = true
      setTab('dashboard')
    } else if (kind === 'reload') {
      setReloadAttempt(value => value + 1)
    } else {
      setInitial(context)
      setBuilderKey(value => value + 1)
      setTab('builder')
    }
  }
  const leaveSetup = action => {
    if (busy) return
    if (setupDirty) setDiscardRequest(action)
    else completeExit(action)
  }
  const backToOverview = () => leaveSetup({ kind: 'overview' })
  const open = context => {
    if (!context?.id && !canManage) return
    leaveSetup({ kind: 'open', context })
  }
  return <DashboardLayout><main className="tt-page tt-workflow"><PageHeader title={admin ? 'Timetable Management' : 'My Timetable'} subtitle={admin ? 'Create, organize, and manage academic schedules.' : 'Your published teaching schedule.'} secondaryActions={admin && tab === 'builder' ? <>{setupDirty && <span className="tt-unsaved-settings" role="status">Unsaved settings</span>}<button type="button" className="tt-button" disabled={busy} onClick={backToOverview}>← Back</button>{canManage && initial?.id && !initial.configure && sources.sections.some(row => same(row.id, initial.sectionId)) && <button className="tt-button tt-primary" disabled={busy || refreshPending} onClick={() => open({ ...contextFor(sources.sections.find(row => same(row.id, initial?.sectionId)), sources), configure: true })}>Create New Timetable Period</button>}</> : null} />
    {error && <p className="tt-error" role="alert">{error}{refreshPending ? <button disabled={busy} onClick={retrySavedRefresh}>Retry saved timetable refresh</button> : <button disabled={busy} onClick={() => leaveSetup({ kind: 'reload' })}>Retry timetable</button>}</p>}
    {loading ? <p role="status">Loading academic data and timetables...</p> : data && <>
      {admin && <div ref={overviewRef} role="region" aria-label="Timetable overview" tabIndex={-1} hidden={tab !== 'dashboard'}><TimetableOverview key={activeAcademicYearId} academicYearId={activeAcademicYearId} tables={tables} sources={sources} open={open} deleteDraft={table => run(() => backendWorkflow.deleteDraft(table), 'Draft timetable deleted.')} busy={busy || refreshPending} canManage={canManage && !refreshPending} /></div>}
      {admin && tab === 'builder' && <TimetableBuilder key={builderKey} defaultAcademicYearId={activeAcademicYearId} selectedCollege={selectedCollege} selectedCampus={selectedCampus} sources={sources} entries={entries} tables={tables} initial={initial} onBack={backToOverview} onSetupDirtyChange={setSetupDirty} busy={busy || refreshPending} enabled={canManage && !refreshPending} refresh={refresh} faculty={setFacultyDrawer} generate={args => run(() => backendWorkflow.generate(args))} saveSetup={(tables, config) => run(() => backendWorkflow.saveSetup(tables, config))} save={(table, form) => mutate(() => backendWorkflow.saveEntry(table, form))} remove={(table, id) => mutate(() => backendWorkflow.removeEntry(table, id))} validate={validate} publish={expected => run(() => backendWorkflow.publish(expected), 'Timetable published.')} reopen={table => run(() => backendWorkflow.reopen(table))} />}
      {tab === 'faculty' && <section className="tt-card">{facultyError && <p className="tt-error" role="alert">{facultyError}</p>}{facultyId ? <FacultyTimetable key={facultyId} facultyId={facultyId} sources={sources} entries={entries} tables={tables} /> : !facultyError && <p className="tt-clean-step">Select a faculty member to view published classes.</p>}</section>}
      {facultyDrawer && <WorkspaceDrawer title="Faculty schedule" icon={FiCalendar} className="tt-faculty-dialog" maxWidth="1000px" close={() => setFacultyDrawer('')}><FacultyTimetable facultyId={facultyDrawer} sources={sources} entries={entries} tables={tables} /></WorkspaceDrawer>}
    </>}
    {discardRequest && <TimetableDiscardDialog title="Discard unsaved timetable settings?"
      onCancel={() => setDiscardRequest(null)} onDiscard={() => completeExit(discardRequest)}>
      {discardRequest.kind === 'reload'
        ? 'Reloading the timetable will discard your unsaved setup edits.'
        : discardRequest.kind === 'open'
          ? 'Opening another timetable will discard your unsaved setup edits.'
          : 'Returning to the timetable overview will discard your unsaved setup edits.'}
    </TimetableDiscardDialog>}
  </main></DashboardLayout>
}

// TimetableDashboard
const name = (rows, id) => rows.find(row => same(row.id, id))?.name || 'Unavailable'

function contextFor(section, sources) {
  const branch = sources.branches.find(row => same(row.id, section.branchId))
  const courseId = section.courseId || branch?.courseId || ''
  const course = sources.courses.find(row => same(row.id, courseId))
  const semester = sources.semesters.find(row => same(row.id, section.semesterId))
  return {
    academicYearId: section.academicYearId || semester?.academicYearId || '',
    departmentId: section.departmentId || branch?.departmentId || course?.departmentId || '',
    courseId, branchId: section.branchId || '', level: academicLevel(semester || {}), semesterId: section.semesterId || '', sectionId: section.id,
  }
}

export function TimetableOverview({ academicYearId, tables, sources, open, canManage, deleteDraft, busy = false }) {
  const [selection, setSelection] = useState({})
  const [timetableId, setTimetableId] = useState('')
  const [draftToDelete, setDraftToDelete] = useState(null)
  const fields = [
    ['courseId', 'Course', sources.courses],
    ['branchId', 'Branch', sources.branches],
    ['semesterId', 'Current Semester', sources.semesters],
    ['sectionId', 'Section', sources.sections],
  ]
  const contexts = sources.sections.filter(active).map(section => contextFor(section, sources))
    .filter(context => same(context.academicYearId, academicYearId) && scopeSections(sources, context).some(section => same(section.id, context.sectionId)))
  const context = contexts.find(row => fields.every(([field]) => same(row[field], selection[field])))
  const savedTimetables = context ? tables.filter(table => matchesScope(table, context) && same(table.sectionId, context.sectionId))
    .sort((first, second) => String(second.updatedAt || second.planning?.calendar?.startDate || '').localeCompare(String(first.updatedAt || first.planning?.calendar?.startDate || '')) || Number(second.id) - Number(first.id)) : []
  const latest = savedTimetables[0]
  const selectedTimetable = savedTimetables.find(table => same(table.id, timetableId)) || latest
  const change = (index, value) => {
    setTimetableId('')
    setSelection(previous => ({
      ...Object.fromEntries(fields.slice(0, index).map(([field]) => [field, previous[field]])),
      [fields[index][0]]: value,
    }))
  }
  return <>
    <section className="tt-card tt-inter-context" aria-label="Timetable academic context">
      {fields.map(([field, label, rows], index) => {
        const ids = new Set(contexts.filter(row => fields.slice(0, index).every(([parent]) => same(row[parent], selection[parent]))).map(row => key(row[field])))
        return <TimetableSelect key={field} label={label} value={selection[field] || ''} options={rows.filter(row => ids.has(key(row.id)))} disabled={!academicYearId || Boolean(index && !selection[fields[index - 1][0]])} onChange={value => change(index, value)} />
      })}
    </section>
    <div className="tt-inter-cards">
      <article className="tt-inter-overview-card">
        <FiUsers size={24} aria-hidden="true" />
        <h2>Timetable Setup</h2>
        <p>Set working days, periods and subject requirements for the selected section.</p>
        <button type="button" className="tt-button tt-primary" disabled={!context || !canManage} onClick={() => open({ ...context, ...(selectedTimetable?.publicationStatus === 'draft' ? selectedTimetable : {}), configure: true })}>Configure timetable →</button>
      </article>
      <article className="tt-inter-overview-card">
        <FiBookOpen size={24} aria-hidden="true" />
        <h2>Generated Timetable</h2>
        <p>Open a saved timetable for the selected section.</p>
        {savedTimetables.length > 1 && <TimetableSelect label="Saved timetable" value={key(selectedTimetable.id)} options={savedTimetables.map(table => ({
          id: key(table.id),
          name: [table.name, table.publicationStatus, 'ID ' + table.id, table.entries.length + ' classes'].filter(Boolean).join(' | '),
        }))} onChange={setTimetableId} />}
        <button type="button" className="tt-button tt-primary" disabled={!selectedTimetable} onClick={() => open(selectedTimetable)}>View timetable →</button>
        {canManage && deleteDraft && selectedTimetable?.publicationStatus === 'draft' &&
          <button type="button" className="tt-button tt-danger" disabled={busy} onClick={() => setDraftToDelete(selectedTimetable)}>Delete Draft</button>}
        {context && !latest && <small role="status">No timetable exists for this context.</small>}
      </article>
    </div>
    {draftToDelete && <WorkspaceDrawer modal title="Delete draft timetable?" busy={busy} close={() => setDraftToDelete(null)}>
      <p>{draftToDelete.name} | ID {draftToDelete.id} | {draftToDelete.entries.length} classes</p>
      <p>This permanently deletes the selected draft and releases its occupied periods.</p>
      <div className="tt-actions">
        <button type="button" className="tt-button" disabled={busy} onClick={() => setDraftToDelete(null)}>Cancel</button>
        <button type="button" className="tt-button tt-danger" disabled={busy} onClick={async () => {
          if (await deleteDraft(draftToDelete)) {
            setTimetableId('')
            setDraftToDelete(null)
          }
        }}>Confirm Delete Draft</button>
      </div>
    </WorkspaceDrawer>}
    <section className="tt-inter-guide" aria-label="Timetable workflow guide">
      <h2>Your scheduling workflow</h2><p>From daily structure to a published academic schedule.</p>
      <ol>{['Period Structure', 'Generate Timetable', 'Validate', 'Publish'].map((label, index) => <li key={label}><span>{index + 1}</span>{label}</li>)}</ol>
    </section>
  </>
}

function readiness(section, sources, entries, table) {
  const scope = contextFor(section, sources)
  const config = table?.planning
  const requirements = subjectRequirements(sources, scope, config?.requirements || {})
  const rooms = roomOptions(sources, entries)
  const issues = config ? [...planningErrors(config, sources, scope, entries), ...(config.automaticErrors || [])] : ['Save and review the timetable period settings before generation.']
  if (!scopeSections(sources, scope).some(row => same(row.id, section.id))) issues.push('Academic relationships are incomplete or changed. Review this section.')
  if (!requirements.length) issues.push('No active subjects match this section.')
  for (const item of requirements) {
    if (!item.faculty.length) issues.push(`${item.subject.name}: no allocated faculty available.`)
    if (!Number.isInteger(item.periodsPerWeek) || item.periodsPerWeek < 1) issues.push(`${item.subject.name}: weekly requirements are missing or ambiguous.`)
    if (!Number.isInteger(item.blockSize) || item.blockSize < 1 || item.periodsPerWeek % item.blockSize) issues.push(`${item.subject.name}: weekly periods must match the consecutive periods per session.`)
    if (!rooms.some(room => config?.rooms?.includes(room.value) && suitableRoom(item.subject, room, scope))) issues.push(`${item.subject.name}: select a suitable classroom or lab.`)
  }
  if (!rooms.length) issues.push('Room references are unavailable.')
  if (entries.filter(row => same(row.sectionId, section.id)).some(row => conflictsFor(row, entries).length)) issues.push('Existing timetable conflicts need review.')
  return { ready: issues.length === 0, issues: [...new Set(issues)] }
}

export function TimetableDashboard({ tables, sources, entries, today, open }) {
  const [summarySelection, setSummarySelection] = useState('')
  const activeSections = useMemo(() => sources.sections.filter(active), [sources.sections])
  const departments = useMemo(() => sources.departments.filter(active), [sources.departments])
  const rooms = useMemo(() => roomOptions(sources, entries), [sources, entries])
  const readinessRows = useMemo(() => activeSections.map(section => {
    const table = tables.filter(item => same(item.sectionId, section.id)).sort((a,b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
    return { section, table, result: readiness(section, sources, entries, table) }
  }), [activeSections, sources, entries, tables])
  const readyCount = readinessRows.filter(row => row.result.ready).length
  const scopedRequirements = activeSections.flatMap(section => subjectRequirements(sources, contextFor(section, sources), readinessRows.find(row => same(row.section.id, section.id))?.table?.planning?.requirements || {}))
  const coveredRequirements = scopedRequirements.filter(item => item.faculty.length && item.periodsPerWeek > 0).length
  const configuredSections = readinessRows.filter(row => row.table?.planning?.periods?.some(period => !['break', 'lunch'].includes(String(period.type || '').toLowerCase()))).length
  const detectedConflicts = conflictPairs(entries).length
  const attention = tables.filter(table => table.planning && schedulingIssues(sources, table, table.planning, table.entries).length || entries.some(row => same(row.timetableId, table.id) && conflictsFor(row, entries).length)).length
  const lifecycleAvailable = tables.some(table => table.publicationStatus === 'draft' || table.publicationStatus === 'published')
  const exportRows = entries.map(row => {
    const table = tables.find(item => same(item.id, row.timetableId))
    return { ...row, timetableName: table?.name || row.timetableName || 'Backend timetable', academicYear: name(sources.years, table?.academicYearId || row.academicYearId), course: name(sources.courses, table?.courseId || row.courseId), branch: name(sources.branches, table?.branchId || row.branchId), semester: name(sources.semesters, table?.semesterId || row.semesterId), status: table?.publicationStatus || row.publicationStatus || 'unavailable' }
  })
  const exportColumns = [
    { value: 'timetableName', label: 'Timetable' }, { value: 'academicYear', label: 'Academic Year' }, { value: 'course', label: 'Course' },
    { value: 'branch', label: 'Branch' }, { value: 'semester', label: 'Semester' }, { value: 'sectionName', label: 'Section' },
    { value: 'dayOfWeek', label: 'Day' }, { value: 'startTime', label: 'Start Time' }, { value: 'endTime', label: 'End Time' },
    { value: 'subjectCode', label: 'Subject Code' }, { value: 'subjectName', label: 'Subject' }, { value: 'facultyName', label: 'Faculty' }, { value: 'classroom', label: 'Room' }, { value: 'status', label: 'Status' },
  ]

  const sectionButton = section => {
    const row = readinessRows.find(item => same(item.section.id, section.id))
    const table = row?.table
    const scope = contextFor(section, sources)
    const state = row.result
    return <button className="tt-recent-table" key={section.id} onClick={() => open(table || scope)}>
      <strong>{section.name || `Section ${section.id}`}</strong>
      <span>{table ? `${table.entries.length} classes | ${table.publicationStatus === 'unavailable' ? 'Lifecycle status unavailable' : table.publicationStatus}` : `${state.ready ? 'Ready to configure' : 'Needs attention'} | No timetable yet`}</span>
      {!state.ready && <small>{state.issues.join(' ')}</small>}
    </button>
  }
  const timetableButton = table => {
    const section = activeSections.find(item => same(item.id, table.sectionId))
    return <button className="tt-recent-table" key={table.id} onClick={() => open(table)}>
      <strong>{table.name || section?.name || `Timetable ${table.id}`}</strong>
      <span>{String(table.publicationStatus || 'Status unavailable')} · {table.entries?.length || 0} classes</span>
    </button>
  }
  const summaryRecords = summarySelection === 'attention'
    ? readinessRows.filter(row => !row.result.ready).map(row => sectionButton(row.section))
    : summarySelection === 'ready'
      ? readinessRows.filter(row => row.result.ready).map(row => sectionButton(row.section))
      : summarySelection === 'draft-published'
        ? tables.filter(table => ['draft', 'published'].includes(String(table.publicationStatus).toLowerCase())).map(timetableButton)
        : readinessRows.map(row => sectionButton(row.section))

  return <div className="tt-dashboard-panel">
    <div className="tt-dashboard-stats" aria-label="Timetable summary">
      {[
        ['Total Sections', activeSections.length, FiUsers], ['Ready for Generation', readyCount, FiCheckCircle],
        ['Needs Attention', activeSections.length - readyCount, FiAlertTriangle],
        ['Draft / Published', lifecycleAvailable ? `${tables.filter(row => row.publicationStatus === 'draft').length} / ${tables.filter(row => row.publicationStatus === 'published').length}` : 'Not Available', FiLayers],
      ].map(([label, value, Icon]) => {
        const selection = label === 'Total Sections' ? 'all' : label === 'Ready for Generation' ? 'ready' : label === 'Needs Attention' ? 'attention' : 'draft-published'
        return <button type="button" className={`tt-card tt-attention-card${summarySelection === selection ? ' is-selected' : ''}`} key={label} aria-expanded={summarySelection === selection} aria-controls="tt-summary-details" onClick={() => setSummarySelection(current => current === selection ? '' : selection)}><strong><Icon aria-hidden="true" />{value}</strong><span>{label}</span><small>{label === 'Ready for Generation' ? 'Show ready sections' : label === 'Needs Attention' ? 'Review section issues' : label === 'Draft / Published' ? 'Show saved timetables' : 'Show active sections'}</small></button>
      })}
    </div>
    <section className="tt-card tt-validation-panel" aria-label="Validation summary">
      <header><h2>Validation summary</h2><span>Based on the latest loaded data</span></header>
      <dl className="tt-readiness-details">
        {[
          ['Active Subjects Loaded', sources.subjects.filter(active).length, FiBookOpen, 'info'],
          ['Subject Requirements Missing', scopedRequirements.filter(item => !Number.isInteger(item.periodsPerWeek) || item.periodsPerWeek < 1).length, FiClipboard, scopedRequirements.some(item => !Number.isInteger(item.periodsPerWeek) || item.periodsPerWeek < 1) ? 'warning' : 'success'],
          ['Requirement and Faculty Coverage', `${coveredRequirements}/${scopedRequirements.length}`, FiUserCheck, coveredRequirements === scopedRequirements.length && scopedRequirements.length ? 'success' : 'warning'],
          ['Room References Loaded', rooms.length, FiHome, rooms.length ? 'info' : 'warning'],
          ['Sections with Period Setup', `${configuredSections}/${activeSections.length}`, FiGrid, configuredSections === activeSections.length && activeSections.length ? 'success' : 'warning'],
          ['Conflicting Pairs in Loaded Entries', detectedConflicts, FiAlertTriangle, detectedConflicts ? 'warning' : 'success'],
        ].map(([label, value, Icon, tone]) => <div key={label} className={`tt-validation-status tt-validation-status--${tone}`}><Icon aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {!activeSections.length && <p>No active sections are available in the loaded academic data.</p>}
    </section>
    {summarySelection && <section id="tt-summary-details" className="tt-card tt-clean-step" aria-label="Timetable KPI records"><header className="tt-card-heading"><div><h2>{summarySelection === 'attention' ? <><FiAlertTriangle aria-hidden="true" /> Sections needing attention</> : summarySelection === 'ready' ? 'Sections ready for generation' : summarySelection === 'draft-published' ? 'Draft and published timetables' : 'Active sections'}</h2><p>Select a section to review its settings in the existing timetable workspace.</p></div><button className="tt-button" onClick={() => setSummarySelection('')}>Close details</button></header><div className="tt-recent-tables">{summaryRecords}</div>{summarySelection === 'attention' && readyCount === activeSections.length && <p>{activeSections.length ? 'All loaded active sections satisfy the saved generation prerequisites.' : 'No active sections to validate.'}</p>}</section>}

    <section className="tt-card tt-clean-step">
      <header className="tt-card-heading"><div><h2><FiLayers aria-hidden="true" />Academic structure</h2><p>Choose a section to open its schedule or start configuration.</p></div><div className="tt-actions"><ExportMenu rows={exportRows} columns={exportColumns} title="Timetable Schedule" filename="timetable-schedule" scope="All timetable classes" /><button className="tt-button tt-primary" onClick={() => open(null)}>Open Builder</button></div></header>
      {!departments.length || !activeSections.length ? <p>Academic structure is not available from the loaded records.</p> : <div className="tt-structure-explorer">{departments.map(department => {
        const branches = sources.branches.filter(row => active(row) && same(row.departmentId ?? sources.courses.find(course => same(course.id, row.courseId))?.departmentId, department.id))
        return <details className="tt-structure-department" key={department.id}>
          <summary>{department.name} <small>{branches.length} branches</small></summary>
          {branches.map(branch => {
            const sections = activeSections.filter(section => same(section.branchId, branch.id))
            const semesterIds = [...new Set(sections.map(section => String(section.semesterId)).filter(Boolean))]
            return <div className="tt-structure-branch" key={branch.id}><h3>{branch.name}</h3>{semesterIds.length ? semesterIds.map(semesterId => {
              const semester = sources.semesters.find(row => same(row.id, semesterId))
              return <details key={semesterId} open><summary>{semester?.name || 'Saved semester unavailable'}</summary><div className="tt-recent-tables">{sections.filter(section => same(section.semesterId, semesterId)).map(sectionButton)}</div></details>
            }) : <p>No active sections.</p>}</div>
          })}
          {!branches.length && <p>No active branches.</p>}
        </details>
      })}</div>}
    </section>
    <section className="tt-card tt-clean-step">
      <header className="tt-card-heading"><h2><FiClock aria-hidden="true" />Recent timetables</h2><span>{today.length} published classes today</span></header>
      {!tables.length ? <p>No timetable records yet. Select a section above to configure one.</p> : <div className="tt-recent-tables">{[...tables].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).map(table => <button className="tt-recent-table" key={`${table.origin}-${table.id}`} onClick={() => open(table)}><strong>{table.name}</strong><span>{name(sources.years, table.academicYearId)} | {name(sources.departments, table.departmentId)} | {name(sources.courses, table.courseId)}</span><small>{table.publicationStatus === 'unavailable' ? 'STATUS UNAVAILABLE' : table.publicationStatus.toUpperCase()} | {table.entries.length} classes{attention && ' | Review attention items'}</small></button>)}</div>}
    </section>

  </div>
}

// TimetableBuilder
const labels = ['Academic Year', 'Course', 'Department', 'Branch', 'Academic Level', 'Semester']
const initialPlanning = (sources, scope, entries) => {
  const year = sources.years.find(row => same(row.id, scope.academicYearId))
  const yearCalendar = sources.yearSettings?.[scope.academicYearId]?.calendar || {}
  return {
    automatic: { ...DAILY_PERIOD_SETUP },
    periods: sources.yearSettings?.[scope.academicYearId]?.periods?.length ? sources.yearSettings[scope.academicYearId].periods : dailyPeriods(DAILY_PERIOD_SETUP).periods,
    calendar: {
      ...yearCalendar,
      startDate: String(yearCalendar.startDate || year?.startDate || '').slice(0, 10),
      endDate: String(yearCalendar.endDate || year?.endDate || '').slice(0, 10),
      workingDays: yearCalendar.workingDays?.length ? yearCalendar.workingDays : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
      reviewed: true,
      holidays: yearCalendar.holidays || [],
    },
    rooms: roomOptions(sources, entries).map(row => row.value),
    requirements: {},
  }
}
const editablePlanning = planning => {
  if (!planning?.calendar) return planning
  const startDate = String(planning.calendar.startDate || '').slice(0, 10)
  const endDate = String(planning.calendar.endDate || '').slice(0, 10)
  return { ...planning, calendar: { ...planning.calendar, startDate, endDate } }
}
export function TimetableBuilder({ mockMode = false, defaultAcademicYearId = '', selectedCollege, selectedCampus, sources, entries, tables, initial, onBack, onSetupDirtyChange, busy, enabled, refresh, faculty, generate, saveSetup, save, remove, validate, publish, reopen }) {
  const [scope, setScope] = useState(initial || { ...Object.fromEntries(hierarchy.map(field => [field, ''])), academicYearId: defaultAcademicYearId || '' })
  const [origin, setOrigin] = useState(initial?.origin || (mockMode ? 'local' : 'backend'))
  const [step, setStep] = useState(initial?.configure ? 2 : initial?.id ? 4 : 1)
  const [selected, setSelected] = useState(initial?.sectionId ? [String(initial.sectionId)] : [])
  const [activeSection, setActiveSection] = useState(initial?.sectionId || '')
  const [planning, updateConfig] = useState(() => initial?.planning ? editablePlanning(initial.planning) : initial?.configure ? initialPlanning(sources, initial, entries) : null)
  const setConfig = next => {
    onSetupDirtyChange?.(true)
    updateConfig(next)
  }
  const [batchIds, setBatchIds] = useState(initial?.id ? [String(initial.id)] : [])
  const [impactOpen, setImpactOpen] = useState(false)
  const options = contextOptions(sources, scope), sections = scopeSections(sources, scope)
  const currentTables = tables.filter(table => (table.origin || 'local') === origin && matchesScope(table, scope) && selected.some(id => same(id, table.sectionId)) && (batchIds.length ? batchIds.some(id => same(id, table.id)) : table.publicationStatus === 'draft' && planning && table.planning?.calendar?.startDate === planning.calendar.startDate && table.planning?.calendar?.endDate === planning.calendar.endDate))
  const table = currentTables.find(row => same(row.sectionId, activeSection)) || currentTables[0]
  const change = (field, value) => {
    const next = changeContext(scope, field, value)
    setScope(next); updateConfig(null); setBatchIds([]); setOrigin(mockMode ? 'local' : 'backend')
    const all = scopeSections(sources, next).map(row => String(row.id))
    setSelected(all); setActiveSection(all[0] || '')
  }
  const setup = () => {
    const existing = initial?.id
      ? tables.find(table => same(table.id, initial.id))
      : tables.find(table =>
        (table.origin || 'local') === origin &&
        table.publicationStatus === 'draft' &&
        matchesScope(table, scope) &&
        selected.some(id => same(id, table.sectionId)))
    if (existing && matchesScope(existing, scope) && selected.some(id => same(id, existing.sectionId))) {
      const existingOrigin = existing.origin || 'local'
      setOrigin(existingOrigin); updateConfig(editablePlanning(existing.planning) || initialPlanning(sources, scope, entries)); setActiveSection(existing.sectionId)
      setStep(existing.publicationStatus === 'draft' ? 2 : 4)
      return
    }
    updateConfig(initialPlanning(sources, scope, entries))
    setStep(2)
  }
  const config = planning
  const periodErrors = config?.automaticErrors || []
  const errors = config ? (periodErrors.length ? periodErrors : planningErrors(config, sources, { ...scope, sectionId: selected[0] }, entries)) : []
  const runGeneration = async (replace, draftOnly = false) => {
    if (periodErrors.length) {
      setStep(2)
      return null
    }
    const result = await generate({ scope: Object.fromEntries(hierarchy.map(field => [field, scope[field]])), selected, config, expected: currentTables, replace, ...(draftOnly ? { draftOnly: true } : {}) })
    if (!result) return result
    onSetupDirtyChange?.(false)
    if (Array.isArray(result)) {
      setBatchIds(result.filter(row => matchesScope(row, scope) && selected.some(id => same(id, row.sectionId)) &&
        row.planning?.calendar?.startDate === config.calendar.startDate && row.planning?.calendar?.endDate === config.calendar.endDate).map(row => String(row.id)))
    }
    setActiveSection(activeSection || selected[0])
    setStep(4)
    return result
  }
  const applySetup = async () => { const result = await saveSetup(currentTables, config); if (result) { onSetupDirtyChange?.(false); setImpactOpen(false); setStep(4) } }
  const setupChanged = currentTables.some(row => JSON.stringify(row.planning) !== JSON.stringify(config))
  const savedEntries = currentTables.flatMap(row => row.entries)
  const canRegenerateForRooms = origin === 'backend' && currentTables.length > 0 && currentTables.every(row =>
    row.publicationStatus === 'draft' &&
    JSON.stringify(row.planning.periods) === JSON.stringify(config?.periods) &&
    JSON.stringify(row.planning.calendar) === JSON.stringify(config?.calendar) &&
    JSON.stringify(row.planning.requirements) === JSON.stringify(config?.requirements))
  const editingSchedule = currentTables.length > 0 && (origin !== 'backend' || savedEntries.length > 0)
  return <section className="tt-clean-builder" aria-label="Timetable Builder">
    <nav className="tt-stepper" aria-label="Builder steps">{['Academic Setup', 'Period Structure', 'Generate Timetable', 'Review & Publish'].map((label, index) => initial?.sectionId && index === 0 ? null : <button key={label} aria-current={step === index + 1 ? 'step' : undefined} className={step === index + 1 ? 'active' : ''} disabled={busy || (index > 0 && !config) || (index === 3 && !currentTables.length) || (currentTables.some(row => row.publicationStatus === 'published') && [1, 2].includes(index))} onClick={() => setStep(index + 1)}><span>{index + 1}</span>{label}</button>)}</nav>
    {step === 1 && <section className="tt-card tt-clean-step"><h2>Academic setup</h2><div className="tt-form-grid"><div className="tt-field"><span>Academic Year</span><div className="tt-readonly-value">{sources.years.find(row => same(row.id, scope.academicYearId))?.name || 'Active academic year unavailable'}</div></div>{hierarchy.slice(1).map((field, index) => <TimetableSelect key={field} label={labels[index + 1]} value={scope[field]} options={options[field]} disabled={busy || Boolean(index && !scope[hierarchy[index]])} onChange={value => change(field, value)} />)}</div>
      {scope.semesterId && <><h3>Sections ({sections.length})</h3><div className="tt-checks">{sections.map(section => <label key={section.id}><input type="checkbox" checked={selected.some(id => same(id, section.id))} onChange={event => setSelected(old => event.target.checked ? [...old, String(section.id)] : old.filter(id => !same(id, section.id)))} />{section.name}</label>)}</div>{!sections.length && <p>No active sections match this academic context.</p>}</>}
      <button className="tt-button tt-primary" disabled={!selected.length || busy} onClick={setup}>Continue</button></section>}
    {step === 2 && config && <PeriodSetupStep config={config} setConfig={setConfig} sources={sources} scope={scope} selected={selected} entries={entries} busy={busy} errors={errors} back={initial?.sectionId && onBack ? onBack : () => setStep(1)} continueSetup={() => setStep(3)} />}
    {step === 3 && config && <><SubjectCoverage sources={sources} scope={scope} selected={selected} config={config} setConfig={setConfig} refresh={refresh} faculty={faculty} disabled={busy} /><div className="tt-actions"><button className="tt-button" onClick={() => setStep(2)}>Back</button><button className="tt-button tt-primary" disabled={busy || !enabled || errors.length > 0} onClick={async () => { if (editingSchedule) { if (setupChanged && savedEntries.length) setImpactOpen(true); else await applySetup() } else await runGeneration(false) }}>{editingSchedule ? 'Save Settings' : busy ? 'Generating timetables…' : 'Generate Timetable'}</button></div>{busy && !editingSchedule && <p role="status">Generating coordinated section drafts and checking campus-wide conflicts...</p>}</>}
    {step === 4 && table && <TimetableWorkspace canManage={enabled} mockMode={mockMode} table={table} tables={currentTables} sources={{ ...sources, selectedCollege, selectedCampus }} entries={entries} busy={busy} section={setActiveSection} faculty={faculty} generate={() => runGeneration(false)} regenerate={() => runGeneration(true)} save={save} remove={remove} validate={validate} publish={publish} reopen={reopen} />}
    {impactOpen && <WorkspaceDrawer modal title="Configuration change impact" busy={busy} close={() => setImpactOpen(false)}><div className="tt-clean-step"><p>Review the existing draft data before applying shared timing changes.</p><div className="tt-live-summary"><article><strong>{currentTables.length}</strong><span>affected sections</span></article><article><strong>{savedEntries.length}</strong><span>existing classes</span></article><article><strong>{new Set(savedEntries.map(row => String(row.facultyId)).filter(Boolean)).size}</strong><span>assigned faculty</span></article><article><strong>{new Set(savedEntries.map(row => row.roomId || row.classroom).filter(Boolean)).size}</strong><span>used rooms</span></article></div><p>Saving settings keeps existing classes in place. {origin === 'backend' && 'Create Empty Draft saves the new setup separately so you can review it before scheduling classes.'} {canRegenerateForRooms && 'To reassign rooms, regenerate automatic classes using the selected rooms. Manual classes will be kept.'}</p><div className="tt-actions"><button className="tt-button" disabled={busy} onClick={() => setImpactOpen(false)}>Cancel</button><button className="tt-button tt-primary" disabled={busy} onClick={applySetup}>Review and Apply</button>{origin === 'backend' && <button className="tt-button" disabled={busy || errors.length > 0} onClick={async () => { if (await runGeneration(false, true)) setImpactOpen(false) }}>Create Empty Draft</button>}{canRegenerateForRooms && <button className="tt-button" disabled={busy || errors.length > 0} onClick={async () => { if (await runGeneration(true)) setImpactOpen(false) }}>Regenerate with Selected Rooms</button>}</div></div></WorkspaceDrawer>}
  </section>
}

// Related PeriodSetupStep component and its private helpers.

function PeriodSetupStep({ config, setConfig, sources, scope, selected, entries, busy, errors, back, continueSetup }) {
  const settings = { ...DAILY_PERIOD_SETUP, ...config.automatic }
  const rooms = roomOptions(sources, entries)
  const startDate = String(config.calendar.startDate || '').slice(0, 10)
  const endDate = String(config.calendar.endDate || '').slice(0, 10)
  const rebuild = changes => setConfig(old => {
    const automatic = { ...DAILY_PERIOD_SETUP, ...old.automatic, ...changes }
    const result = dailyPeriods(automatic, old.periods)
    return { ...old, automatic, periods: result.errors.length ? old.periods : result.periods, automaticErrors: result.errors }
  })
  const workingDays = config.calendar.workingDays
  const periods = config.automaticErrors?.length ? [] : config.periods
  const teachingPeriods = periods.filter(isTeachingPeriod)
  const minutes = slots => slots.reduce((total, period) => total + timeMinutes(period.endTime) - timeMinutes(period.startTime), 0)
  const requirementsBySection = selected.map(sectionId => subjectRequirements(sources, { ...scope, sectionId }, config.requirements))
  const completeTargets = requirementsBySection.length > 0 && requirementsBySection.every(items => items.length && items.every(({ periodsPerWeek, blockSize }) =>
    Number.isInteger(periodsPerWeek) && periodsPerWeek > 0 &&
    Number.isInteger(blockSize) && blockSize > 0 && periodsPerWeek % blockSize === 0))
  const withinMaximumCapacity = requirementsBySection.every(items => items.reduce((total, item) => total + item.periodsPerWeek, 0) <= workingDays.length * 24)
  const recommendation = completeTargets && withinMaximumCapacity && recommendDailyPeriods(settings, workingDays.length,
    requirementsBySection.map(items => items.flatMap(({ periodsPerWeek, blockSize }) => Array(periodsPerWeek / blockSize).fill(blockSize))))
  const calendar = (field, value) => setConfig(old => ({ ...old, calendar: { ...old.calendar, [field]: value, reviewed: true } }))
  const field = (name, label, { type = 'number', min = 1, max, disabled } = {}) => <label className="tt-field">
    <span>{label}</span><input type={type} min={type === 'number' ? min : undefined} max={max} step={type === 'number' ? 1 : 60} value={type === 'time' ? String(settings[name] ?? '').slice(0, 5) : settings[name]} disabled={disabled} onChange={event => rebuild({ [name]: event.target.value })} />
  </label>
  return <section className="tt-card tt-clean-step tt-period-studio" aria-label="Daily Schedule Setup">
    <header className="tt-setup-heading"><span><FiClock aria-hidden="true" /></span><div><h2>Period Structure</h2><p>Configure the teaching day and see how it repeats across the week.</p></div></header>
    {errors.length > 0 && <div className="tt-error" role="alert">{errors.map(error => <p key={error}>{error}</p>)}</div>}
    <div className="tt-period-layout">
      <fieldset className="tt-period-controls" disabled={busy}>
        <legend className="tt-sr-only">Daily timetable settings</legend>
        <section className="tt-setup-panel">
          <h3>Teaching hours</h3>
          <div className="tt-period-inputs">
            {field('startTime', 'College Start Time', { type: 'time' })}
            {field('periodsPerDay', 'Periods Per Day', { max: 24 })}
            {field('duration', 'Period Duration (minutes)', { max: 720 })}
          </div>
        </section>
        <section className="tt-setup-panel">
          <h3>Breaks and lunch</h3>
          <div className="tt-period-breaks">
            {[['break', 'Short Break', 'Break'], ['lunch', 'Lunch', 'Lunch']].map(([kind, label, placement]) => <div className="tt-period-break" key={kind}>
              <FiCoffee aria-hidden="true" />
              {field(`${kind}Duration`, `${label} (minutes, 0 to disable)`, { min: 0, max: 240 })}
              {field(`${kind}After`, `${placement} after period`, { max: Math.max(1, Number(settings.periodsPerDay) - 1), disabled: Number(settings[`${kind}Duration`]) === 0 })}
            </div>)}
          </div>
        </section>
        <section className="tt-setup-panel">
          <h3>Working days</h3>
          <div className="tt-period-days">{WEEKDAYS.map(day => <label key={day}>
            <input type="checkbox" aria-label={day} checked={workingDays.includes(day)} onChange={event => calendar('workingDays', event.target.checked ? WEEKDAYS.filter(value => value === day || workingDays.includes(value)) : workingDays.filter(value => value !== day))} />
            {day.slice(0, 3)}
          </label>)}</div>
          <div className="tt-period-validity"><FiCalendar aria-hidden="true" /><div><strong>Academic year validity</strong><span>{startDate && endDate ? `${startDate} – ${endDate}` : 'Dates unavailable'}</span></div></div>
        </section>
        <details className="tt-setup-panel tt-period-rooms"><summary>Available rooms <span>{config.rooms.length} selected</span></summary>
          <div className="tt-checks">{rooms.map(room => <label key={room.value}><input type="checkbox" checked={config.rooms.includes(room.value)} onChange={event => setConfig(old => ({ ...old, rooms: event.target.checked ? [...old.rooms, room.value] : old.rooms.filter(value => value !== room.value) }))} />{room.name}</label>)}</div>
          {!rooms.length && <p>Configure a section room in Section Management.</p>}
        </details>
      </fieldset>

      <section className="tt-setup-panel tt-period-preview" aria-label="Generated Period Structure">
        <header><h3>Teaching day preview</h3>{periods.length > 0 && <span>{slotTime({ startTime: periods[0].startTime, endTime: periods.at(-1).endTime })}</span>}</header>
        {periods.length > 0 ? <>
          <dl className="tt-period-metrics">
            <div><dt>Weekly slots</dt><dd>{teachingPeriods.length * workingDays.length}</dd></div>
            <div><dt>Teaching / day</dt><dd>{minutes(teachingPeriods)} min</dd></div>
            <div><dt>Breaks / day</dt><dd>{minutes(periods.filter(period => !isTeachingPeriod(period)))} min</dd></div>
          </dl>
          <ol className="tt-generated-periods">{periods.map((period, index) => <li key={periodKey(period)} data-kind={periodType(period)}>
            <span className="tt-period-time">{slotTime(period)}</span>
            <strong>{periodLabel(period, index)}</strong><span>{minutes([period])} min</span>
          </li>)}</ol>
        </> : <p>Enter valid teaching hours and break settings to preview the day.</p>}
        <div className="tt-period-recommendation">
          <FiTarget aria-hidden="true" />
          <div><strong>{recommendation ? `Recommended: ${recommendation.automatic.periodsPerDay} periods per day` : 'Period recommendation'}</strong>
            <p>{recommendation
              ? `The busiest section needs ${recommendation.weeklyTarget} periods per week. This leaves ${recommendation.freePeriods} slots before room and faculty checks.`
              : completeTargets ? 'No recommendation fits the selected working days, teaching hours, and break placement.'
                : 'Set weekly subject targets and compatible session lengths to see a recommendation.'}</p>
            {recommendation && <button type="button" className="tt-button" disabled={busy} onClick={() => rebuild(recommendation.automatic)}>Apply recommendation</button>}
          </div>
        </div>
      </section>
    </div>
    <footer className="tt-actions"><button className="tt-button" onClick={back}>Back</button><button className="tt-button tt-primary" disabled={busy || Boolean(errors.length)} onClick={continueSetup}>Continue to Subjects</button></footer>
  </section>
}


// Related SubjectCoverage component and its private helpers.

export function WeeklyRequirement({ allocation, refresh, disabled }) {
  const [draft, setDraft] = useState(null)
  const value = draft ?? allocation.periodsPerWeek ?? ''
  const [busy, setBusy] = useState(false), [error,setError] = useState(''), [pending,setPending] = useState(false)
  const lock = useRef(false), acknowledged = useRef(false)
  return <form className="tt-weekly-requirement" onSubmit={async event => {
    event.preventDefault()
    if(disabled || lock.current)return
    if(!Number.isInteger(Number(value)) || Number(value)<1){setError('Weekly periods must be a positive whole number.');return}
    lock.current=true;setBusy(true);setError('')
    try {
      if(!acknowledged.current){await updateWeeklyRequirement(allocation,value);acknowledged.current=true;setPending(true)}
      await refresh();acknowledged.current=false;setPending(false);setDraft(null);showToast('Weekly requirement saved.','success')
    } catch(reason){setError(reason.message || 'Unable to save weekly requirement.')}
    finally{lock.current=false;setBusy(false)}
  }}><input aria-label={'Weekly periods for '+(allocation.facultyName || allocation.facultyId)+', section '+allocation.sectionId} type="number" min="1" step="1" value={value} disabled={busy || disabled || pending} onChange={event => { setDraft(event.target.value); setError('') }}/><span>/ week</span><button className="tt-button" disabled={busy || disabled || (!pending && Number(value)===Number(allocation.periodsPerWeek))}>{busy ? 'Saving…' : pending ? 'Retry requirement refresh' : 'Save'}</button>{error && <p role="alert">{error}</p>}</form>
}

function coverageRequirement(item, periods) {
  const { periodsPerWeek, blockSize, faculty } = item
  const hasTarget = Number.isInteger(periodsPerWeek) && periodsPerWeek > 0
  const issues = []
  if (!hasTarget) issues.push('Weekly target missing')
  if (!faculty.length) issues.push('Faculty not assigned')
  if (!Number.isInteger(blockSize) || blockSize < 1) issues.push('Enter a positive whole session length')
  else if (!periodSessions(periods, blockSize).length) issues.push('No consecutive slot fits')
  else if (hasTarget && periodsPerWeek % blockSize) issues.push('Target must divide into whole sessions')
  return { ...item, hasTarget, issues }
}

function SectionCoverageCell({ requirement, included, allocations, facultyById, faculty, refresh, disabled }) {
  const sectionFaculty = new Set(allocations.map(allocation => key(allocation.facultyId)))
  return <div className="tt-coverage-cell">
    {included ? <>
      {requirement?.hasTarget && <strong className="tt-coverage-target">{requirement.periodsPerWeek} periods / week</strong>}
      {requirement?.issues.map(issue => <span key={issue} className="tt-coverage-gap"><FiAlertTriangle aria-hidden="true" />{issue}</span>)}
    </> : <span className="tt-coverage-excluded">Excluded from generation</span>}
    {allocations.map(allocation => {
      const person = facultyById.get(key(allocation.facultyId))
      return <div className="tt-coverage-allocation" key={allocation.allocationId ?? allocation.id ?? allocation.facultyId}>
        {person ? <button type="button" className="tt-text-button" onClick={() => faculty(person.id)}><FiUserCheck aria-hidden="true" />{person.name}</button> : <span>Inactive faculty</span>}
        <WeeklyRequirement allocation={allocation} refresh={refresh} disabled={disabled} />
      </div>
    })}
    {requirement?.faculty.filter(person => !sectionFaculty.has(key(person.id))).map(person =>
      <button key={person.id} type="button" className="tt-text-button" onClick={() => faculty(person.id)}>{person.name}</button>)}
  </div>
}

function SubjectCoverage({ sources, scope, selected, config, setConfig, refresh, faculty, disabled }) {
  const subjects = eligibleSubjects(sources.subjects, scope)
  const sections = sources.sections.filter(row => selected.some(id => same(id, row.id)))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [focusedSection, setFocusedSection] = useState('')
  const change = (id, field, value) => setConfig(old => ({ ...old, requirements: { ...old.requirements, [id]: { ...old.requirements[id], [field]: value } } }))
  const periods = config.automaticErrors?.length ? [] : config.periods
  const weeklySlots = config.calendar.workingDays.length * periods.filter(isTeachingPeriod).length
  const facultyById = new Map(sources.faculty.filter(active).map(person => [key(person.id), person]))
  const allocationsBySubjectSection = new Map()
  for (const allocation of sources.allocations) {
    if (!active(allocation) || !matchesScope(allocation, scope, ['branchId', 'semesterId']) ||
      !['academicYearId', 'courseId'].every(field => !allocation[field] || same(allocation[field], scope[field]))) continue
    const id = JSON.stringify([key(allocation.subjectId), key(allocation.sectionId)])
    if (!allocationsBySubjectSection.has(id)) allocationsBySubjectSection.set(id, [])
    allocationsBySubjectSection.get(id).push(allocation)
  }
  const sectionCoverage = sections.map(section => {
    const requirements = subjectRequirements(sources, { ...scope, sectionId: section.id }, config.requirements).map(item => coverageRequirement(item, periods))
    const demand = requirements.reduce((sum, item) => sum + (item.hasTarget ? item.periodsPerWeek : 0), 0)
    return { section, demand, targetsMissing: requirements.some(item => !item.hasTarget), requirements: new Map(requirements.map(item => [key(item.subject.id), item])) }
  })
  const rows = subjects.map(subject => {
    const id = key(subject.id)
    const settings = config.requirements[id] || {}
    const included = settings.selected !== false
    const cells = sectionCoverage.map(({ section, requirements }) => ({ section, requirement: requirements.get(id) }))
    const effectiveTargets = [...new Set(cells.map(({ requirement }) => requirement).filter(item => item?.hasTarget).map(item => item.periodsPerWeek))]
    const hasIssue = included && cells.some(({ section, requirement }) => (!focusedSection || same(section.id, focusedSection)) && requirement?.issues.length)
    const text = [subject.subjectCode, subject.name, subject.subjectType || subject.type].join(' ').toLowerCase()
    return { subject, id, settings, included, cells, effectiveTargets, hasIssue, matchesQuery: text.includes(query.trim().toLowerCase()) }
  })
  const includedCount = rows.filter(row => row.included).length
  const issueCount = rows.filter(row => row.hasIssue).length
  const excludedCount = rows.length - includedCount
  const matches = row => row.matchesQuery && (filter === 'all' || (filter === 'included' && row.included) || (filter === 'issues' && row.hasIssue))
  const count = rows.filter(matches).length
  return <section className="tt-card tt-clean-step tt-coverage-studio">
    <header className="tt-setup-heading"><span><FiUsers aria-hidden="true" /></span><div><h2>Subjects & faculty coverage</h2><p>Choose what to generate and review the weekly demand for each section.</p></div></header>
    {!subjects.length ? <p>No active subjects are mapped to this semester.</p> : <>
      <div className="tt-coverage-summary" aria-label="Subject coverage readiness">
        <article><span><FiBookOpen aria-hidden="true" /> Included subjects</span><strong>{includedCount} <small>/ {subjects.length}</small></strong>{excludedCount > 0 && <small>{excludedCount} excluded from generation</small>}</article>
        <article className={issueCount ? 'is-warning' : 'is-ready'}><span>{issueCount ? <FiAlertTriangle aria-hidden="true" /> : <FiCheckCircle aria-hidden="true" />} Subjects needing attention</span><strong>{issueCount}</strong><small>{focusedSection ? 'In the displayed section' : 'Across selected sections'}</small></article>
        <article><span><FiCalendar aria-hidden="true" /> Weekly slots per section</span><strong>{weeklySlots}</strong><small>Before holidays and scheduling conflicts</small></article>
      </div>
      <ul className="tt-coverage-capacity" aria-label="Weekly demand by section">{sectionCoverage.map(({ section, demand, targetsMissing }) => <li key={section.id} data-over={demand > weeklySlots}>
        <strong>{section.name}</strong><span>{demand} / {weeklySlots} periods{targetsMissing && ' from known targets'}</span>
        {weeklySlots > 0 && <meter max={weeklySlots} value={Math.min(demand, weeklySlots)} aria-label={`${section.name} capacity required`} />}
        <small>{demand > weeklySlots ? `${demand - weeklySlots} over capacity` : targetsMissing ? 'Some weekly targets are missing' : `${weeklySlots - demand} slots available`}</small>
      </li>)}</ul>
      <div className="tt-coverage-worktable">
        <div className="tt-coverage-controls">
          <label className="tt-coverage-search"><FiSearch aria-hidden="true" /><span className="tt-sr-only">Search subjects</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subjects or codes" /></label>
          <div className="tt-review-filters" role="group" aria-label="Filter planning subjects">
            {[['all', `All (${subjects.length})`], ['included', `Included (${includedCount})`], ['issues', `Needs attention (${issueCount})`]].map(([value, label]) =>
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
          </div>
          {sections.length > 1 && <label className="tt-coverage-section-filter"><span className="tt-sr-only">Section to display</span><select value={focusedSection} onChange={event => setFocusedSection(event.target.value)}>
            <option value="">All sections</option>{sections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}
          </select></label>}
        </div>
        <div className="tt-coverage-scroll" role="region" aria-label="Coverage settings table" tabIndex={0}>
          <table className="tt-coverage">
            <thead><tr><th scope="col">Subject</th><th scope="col">Periods / session</th><th scope="col">Weekly target override</th>{sections.map(section =>
              <th scope="col" key={section.id} hidden={Boolean(focusedSection && !same(section.id, focusedSection))}>{section.name}<small>Effective target and faculty allocation</small></th>)}</tr></thead>
            <tbody>{rows.map(row => {
              const { subject, id, settings, included, cells, effectiveTargets } = row
              const lab = isLabSubject(subject)
              const locked = disabled || !included
              return <tr key={id} hidden={!matches(row)} data-included={included}>
                <th scope="row"><label className="tt-coverage-subject">
                  <input type="checkbox" aria-label={`Include ${subject.name}`} disabled={disabled} checked={included} onChange={event => change(id, 'selected', event.target.checked)} />
                  <span>{subject.subjectCode && <span className="tt-coverage-code">{subject.subjectCode}</span>}<strong>{subject.name}</strong><small>{subject.subjectType || subject.type || 'Subject'}{subject.credits ? ` · ${subject.credits} credits` : ''}</small></span>
                </label></th>
                <td><div className="tt-coverage-block">
                  <input aria-label={`Consecutive periods for ${subject.name}`} type="number" min="1" step="1" disabled={locked || lab} value={lab ? 2 : settings.blockSize ?? 1} onChange={event => change(id, 'blockSize', event.target.value)} />
                  {lab && <small>Fixed for practicals</small>}
                </div></td>
                <td><div className="tt-coverage-block">
                  <input aria-label={`Weekly target override for ${subject.name}`} type="number" min="1" step="1" disabled={locked} value={settings.periodsPerWeek ?? ''} placeholder={effectiveTargets.length === 1 ? String(effectiveTargets[0]) : '—'} onChange={event => change(id, 'periodsPerWeek', event.target.value)} />
                  <small>{settings.periodsPerWeek ? 'Planning override' : effectiveTargets.length > 1 ? 'Varies by section' : 'Uses allocation'}</small>
                </div></td>
                {cells.map(({ section, requirement }) => <td key={section.id} hidden={Boolean(focusedSection && !same(section.id, focusedSection))}>
                  <SectionCoverageCell requirement={requirement} included={included} facultyById={facultyById} faculty={faculty}
                    allocations={allocationsBySubjectSection.get(JSON.stringify([id, key(section.id)])) || []} refresh={refresh} disabled={locked} />
                </td>)}
              </tr>
            })}{count === 0 && <tr><td className="tt-coverage-empty" colSpan={(focusedSection ? 1 : sections.length) + 3}>
              {filter === 'issues' && !query ? 'No subjects need attention in this view.' : 'No subjects match these filters.'}
            </td></tr>}</tbody>
          </table>
        </div>
        <div className="tt-coverage-footer"><span role="status">{count} of {subjects.length} subjects shown</span><span>Overrides apply to this timetable. Save updates the faculty allocation.</span></div>
      </div>
    </>}
  </section>
}

// TimetableWorkspace
export function TimetableWorkspace({ canManage = true, mockMode = false, table, tables, sources, entries, busy, section, faculty, generate, regenerate, save, remove, validate, publish, reopen }) {
  const [drawer, setDrawer] = useState(null), [issues, setIssues] = useState([]), [validatedRevision, setValidatedRevision] = useState(''), [highlight, setHighlight] = useState('')
  const rows = entries.filter(row => same(row.timetableId, table.id)), draft = canManage && table.publicationStatus === 'draft'
  const local = !mockMode || table.origin !== 'backend'
  const revisionKey = JSON.stringify(tables.map(row => [String(row.id), row.revision, row.entries, row.planning]).sort(([a], [b]) => a.localeCompare(b)))
  const validationCurrent = Boolean(validatedRevision) && validatedRevision === revisionKey
  const blockingIssues = issues.filter(issue => issue.blocking !== false)
  const canPublish = local && draft && validationCurrent && blockingIssues.length === 0
  const unscheduled = schedulingIssues(sources, table, table.planning, table.entries)
  const conflicts = rows.filter(active).flatMap(row => conflictsFor(row, entries).map(item => ({ ...item, reason: item.message, sectionId: table.sectionId, entryId: row.id })))
  const review = async () => {
    setValidatedRevision('')
    const result = await validate(tables)
    if (result) {
      setIssues(result)
      setValidatedRevision(revisionKey)
      setDrawer({ kind: 'validation' })
    }
  }
  const categoryCounts = [
    ['Section conflicts', issue => /section conflict|section is already|section overlap/i.test(issue.reason)],
    ['Faculty conflicts', issue => /faculty conflict|faculty is already|faculty overlap/i.test(issue.reason)],
    ['Room conflicts', issue => /classroom|room conflict|room is already|room overlap/i.test(issue.reason)],
    ['Period conflicts', issue => /period|break|lunch|time range|overlap|invalid slot/i.test(issue.reason)],
    ['Subject requirements', issue => /requirement|weekly|allocation|unscheduled/i.test(issue.reason)],
  ].map(([label, matches]) => [label, issues.filter(matches).length])
  const drawerIssues = drawer?.kind === 'unscheduled' ? unscheduled : drawer?.kind === 'conflicts' ? conflicts : issues
  const focus = issue => { section(issue.sectionId || table.sectionId); setHighlight(issue.entryId || ''); setDrawer(null) }
  const campus = sources.campuses?.find(row => same(row.id, table.campusId)) || sources.campuses?.find(row => same(row.campusId, table.campusId))
  const college = sources.colleges?.find(row => same(row.id, table.collegeId)) || sources.colleges?.find(row => same(row.collegeId, table.collegeId))
  const collegeName = table.campusName || table.collegeName || table.institutionName || rows.find(row => row.campusName)?.campusName || rows.find(row => row.collegeName)?.collegeName || sources.selectedCampus?.name || sources.selectedCampus?.campusName || sources.selectedCollege?.collegeName || sources.selectedCollege?.name || sources.campusName || sources.collegeName || campus?.campusName || campus?.name || campus?.institutionName || college?.collegeName || college?.name || 'College'
  const departmentName = sources.departments.find(row => same(row.id, table.departmentId))?.name || ''
  const yearName = sources.years.find(row => same(row.id, table.academicYearId))?.name || ''
  const semesterName = sources.semesters.find(row => same(row.id, table.semesterId))?.name || ''
  const sectionName = sources.sections.find(row => same(row.id, table.sectionId))?.name || ''
  return <section className="tt-card tt-clean-workspace" data-print-scope>
    <div className="tt-timetable-print-heading" data-print-only><h1>{collegeName}</h1><h2>{departmentName || 'Department'} Timetable</h2><p><span><strong>Year / Semester:</strong> {[yearName, semesterName].filter(Boolean).join(' · ')}</span><span><strong>Section:</strong> {sectionName}</span><span><strong>Academic Year:</strong> {yearName}</span></p></div>
    {tables.length > 1 && <nav className="tt-section-tabs" aria-label="Sections" data-no-print>{tables.map(item => {
      const missing = schedulingIssues(sources, item, item.planning, item.entries).length
      const count = entries.filter(row => same(row.timetableId, item.id)).filter(row => conflictsFor(row, entries).length).length
      return <button className={`tt-button ${item.id === table.id ? 'tt-primary' : ''}`} key={item.id} onClick={() => { section(item.sectionId); setHighlight('') }}><strong>{sources.sections.find(row => same(row.id, item.sectionId))?.name}</strong><small>{item.entries.length} classes | {missing} unscheduled | {count} conflicts</small></button>
    })}</nav>}
    <header className="tt-card-heading"><div><h2>{table.name}</h2><span className="tt-status">{table.publicationStatus === 'published' ? 'PUBLISHED' : !local ? 'STATUS UNAVAILABLE' : validationCurrent ? blockingIssues.length ? 'VALIDATION FAILED' : 'READY TO PUBLISH' : 'DRAFT · NEEDS VALIDATION'}</span><div className="tt-actions tt-workspace-counts"><span>{rows.length} Scheduled</span><button className="tt-button" onClick={() => { setDrawer({ kind: 'unscheduled' }) }}>{unscheduled.length} Unscheduled</button><button className="tt-button" onClick={() => { setDrawer({ kind: 'conflicts' }) }}>{conflicts.length} Conflicts</button></div></div><div className="tt-actions" data-no-print>
      <PrintDetailsButton title={table.name} />
      <ExportMenu rows={rows} columns={[
        { label: 'Day', value: 'dayOfWeek' }, { label: 'Start', value: 'startTime' }, { label: 'End', value: 'endTime' },
        { label: 'Subject', value: 'subjectName' }, { label: 'Faculty', value: 'facultyName' }, { label: 'Room', value: 'classroom' },
      ]} title={table.name} filename="timetable" reportType="excel" onDownload={exportToExcelXml} />
      {draft && local && <button className="tt-button" disabled={busy} onClick={generate}>Generate Missing</button>}
      {local && (draft || mockMode) && <details className="tt-more-actions"><summary className="tt-button">More Actions <span aria-hidden="true">⌄</span></summary>{draft ? <button className="tt-button" disabled={busy} onClick={() => setDrawer({ kind: 'regenerate' })}>Regenerate</button> : <button className="tt-button" disabled={busy} onClick={() => setDrawer({ kind: 'reopen' })}>Open as Draft</button>}</details>}
        <button className="tt-button" disabled={busy || !local} title={!local ? 'Validation is unavailable for backend timetables.' : undefined} onClick={review}>Validate</button>
        <button className="tt-button tt-primary" disabled={busy || !canPublish} title={!local ? 'Publishing requires a timetable lifecycle API.' : !draft ? 'This timetable is already published.' : !validationCurrent ? 'Validate this exact timetable revision before publishing.' : blockingIssues.length ? 'Resolve blocking validation issues before publishing.' : undefined} onClick={() => setDrawer({ kind: 'publish', revisions: tables.map(row => ({ id: row.id, revision: row.revision })) })}>Publish</button>
    </div></header>
    {!local && <p className="tt-notice">Backend entries use existing timetable and slot IDs. Publication status is not supplied by the entry API; publish and generation require a timetable lifecycle API.</p>}
    <p>Timetable Validity Period: {table.planning.calendar.startDate || 'Not configured'} – {table.planning.calendar.endDate || 'Not configured'}</p>
    <TimetableGrid rows={rows} periods={table.planning.periods} workingDays={table.planning.calendar.workingDays} subjects={sources.subjects} editable={draft || (!local && table.publicationStatus === 'unavailable')} add={row => setDrawer({ kind: 'entry', initial: row })} inspect={row => setDrawer({ kind: 'entry', initial: row })} faculty={faculty} highlight={highlight} clearHighlight={() => setHighlight('')} />
    <TimetableScheduleAnalysis key={table.id} table={table} sources={sources} rows={rows} entries={entries} conflicts={conflicts} unscheduled={unscheduled}
      onReviewUnscheduled={() => setDrawer({ kind: 'unscheduled' })} onInspectEntry={row => setDrawer({ kind: 'entry', initial: row })} />
    {drawer?.kind === 'entry' && <ScheduleDialog key={`${table.id}-${drawer.initial.id || 'new'}`} initial={drawer.initial} table={table} sources={sources} entries={entries} save={form => save(table, form)} remove={id => remove(table, id)} close={() => setDrawer(null)} readOnly={!canManage || table.publicationStatus === 'published'} />}
    {['validation', 'unscheduled', 'conflicts'].includes(drawer?.kind) && <WorkspaceDrawer title={drawer.kind === 'validation' ? 'Validation result' : drawer.kind === 'unscheduled' ? 'Unscheduled requirements' : 'Conflicts'} close={() => setDrawer(null)}><div className="tt-clean-step">{drawer.kind === 'validation' && <><h3>{blockingIssues.length ? 'VALIDATION FAILED' : 'READY TO PUBLISH'}</h3><div className="tt-validation-summary">{categoryCounts.map(([label, count]) => <div key={label}><span>{label}</span><strong>{count}</strong></div>)}</div><p>{validationCurrent ? 'Checked against the current timetable revision and loaded campus schedule.' : 'Timetable changed after validation. Validate again before publishing.'}</p></>}{!drawerIssues.length ? <p>No issues found.</p> : drawerIssues.map((issue, index) => <button className="tt-issue" key={`${issue.tableId || ''}-${issue.entryId || ''}-${index}`} onClick={() => focus(issue)}><strong>{issue.blocking === false ? 'Warning · ' : ''}{sources.sections.find(row => same(row.id, issue.sectionId || table.sectionId))?.name || `Section ${issue.sectionId || table.sectionId}`} · {issue.subjectName || ''}</strong><span>{issue.reason}</span>{issue.entryId && <small>View Issue</small>}</button>)}</div></WorkspaceDrawer>}
    {['publish', 'regenerate', 'reopen'].includes(drawer?.kind) && <WorkspaceDrawer modal title={drawer.kind === 'publish' ? 'Publish timetable' : drawer.kind === 'regenerate' ? 'Regenerate selected sections?' : 'Open published timetable as draft?'} busy={busy} close={() => setDrawer(null)}><div className="tt-clean-step"><p>{table.name}</p>{drawer.kind === 'publish' ? <><p>Academic scope: {sources.years.find(row => same(row.id, table.academicYearId))?.name || 'Unavailable'} · {sources.branches.find(row => same(row.id, table.branchId))?.name || 'Unavailable'} · {tables.length} section(s)</p><p>Current status: {table.publicationStatus.toUpperCase()} · Validation: READY TO PUBLISH · Blocking conflicts: 0</p><p className="tt-notice">{mockMode ? "Mock Mode: this publishes only to this browser's timetable view." : 'This publishes the selected timetable period through the backend. Existing published timetables are retained.'}</p></> : <p>{drawer.kind === 'regenerate' ? 'Generated scheduling may be replaced across the selected sections. Manual additions, edits and moves will be preserved.' : 'This section will stop appearing in published faculty schedules until it is published again.'}</p>}<div className="tt-actions"><button className="tt-button" disabled={busy} onClick={() => setDrawer(null)}>Cancel</button><button className="tt-button tt-primary" disabled={busy || (drawer.kind === 'publish' && !canPublish)} onClick={async () => { const result = drawer.kind === 'publish' ? await publish(tables) : drawer.kind === 'regenerate' ? await regenerate() : await reopen(table); if (result) setDrawer(null) }}>Confirm {drawer.kind === 'publish' ? 'Publish Timetable' : drawer.kind === 'regenerate' ? 'Regenerate' : 'Open Draft'}</button></div></div></WorkspaceDrawer>}
  </section>
}

// FacultyTimetable
const facultyDateFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const facultyWeekFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dateAtNoon = date => new Date(`${date}T12:00:00Z`)
const shiftFacultyDate = (date, offset) => new Date(date.getTime() + offset * 86_400_000)

function FacultyScheduleStatus({ icon: Icon, label, entries, empty, current = false }) {
  return <article className="tt-faculty-status" data-current={current && entries.length > 0}>
    <span className="tt-faculty-status__icon"><Icon aria-hidden="true" /></span>
    <div><h3>{label}</h3>
      {entries.length ? entries.map(row => <div className="tt-faculty-status__entry" key={`${row.timetableId}-${row.id}`}><strong>{subjectLabel(row)}</strong><small>{[slotTime(row), row.classroom].filter(Boolean).join(' · ')}</small></div>) : <strong>{empty}</strong>}
    </div>
  </article>
}

export function FacultyTimetable({ facultyId, sources, entries, tables, inspect }) {
  const [view, setView] = useState('day')
  const [date, setDate] = useState(localDate)
  const [now, setNow] = useState(() => new Date())
  const faculty = sources.faculty.find(row => same(row.id, facultyId))
  const department = sources.departments.find(row => same(row.id, faculty?.departmentId))?.name
  const staffMeta = [department, faculty?.employeeId && `Employee ID: ${faculty.employeeId}`].filter(Boolean)
  const initials = faculty?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  const weekly = view === 'week'
  const today = localDate(now)
  const selectedDate = dateAtNoon(date)
  const hasDate = Number.isFinite(selectedDate.getTime())
  const weekStart = shiftFacultyDate(selectedDate, -((selectedDate.getUTCDay() + 6) % 7))
  const weekDates = hasDate && weekly ? Array.from({ length: 7 }, (_, index) => shiftFacultyDate(weekStart, index).toISOString().slice(0, 10)) : []
  const rows = weekly
    ? [...new Map(weekDates.flatMap(day => publishedForFaculty(facultyId, entries, tables, day)).map(row => [`${row.timetableId}:${row.id}`, row])).values()]
    : hasDate ? publishedForFaculty(facultyId, entries, tables, date).sort((a, b) => a.startTime.localeCompare(b.startTime)) : []
  const sectionCount = new Set(rows.map(row => row.sectionId).filter(Boolean)).size
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showStatus = !weekly && date === today
  const current = showStatus ? rows.filter(row => {
    const start = timeMinutes(row.startTime)
    const end = timeMinutes(row.endTime)
    return start != null && end != null && start <= nowMinutes && end > nowMinutes
  }) : []
  const next = showStatus ? rows.find(row => timeMinutes(row.startTime) > nowMinutes) : null
  const periodLabel = hasDate ? weekly ? facultyWeekFormat.formatRange(weekStart, shiftFacultyDate(weekStart, 6)) : facultyDateFormat.format(selectedDate) : 'Choose a schedule date'
  const moveDate = direction => setDate(shiftFacultyDate(selectedDate, direction * (weekly ? 7 : 1)).toISOString().slice(0, 10))

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return <section className="tt-faculty-schedule" aria-label="Teaching timetable">
    <header className="tt-faculty-profile">
      <div className="tt-faculty-identity">
        <span className="tt-faculty-avatar" aria-hidden="true">{initials || <FiUsers />}</span>
        <div><h2>{faculty?.name || 'My Timetable'}</h2>{staffMeta.length > 0 && <p>{staffMeta.join(' · ')}</p>}</div>
      </div>
      <dl className="tt-faculty-metrics" aria-label="Schedule totals">
        <div><dt>Teaching sessions</dt><dd>{rows.length}</dd></div>
        <div><dt>Sections</dt><dd>{sectionCount}</dd></div>
      </dl>
    </header>

    <div className="tt-faculty-toolbar">
      <div className="tt-faculty-view" role="group" aria-label="Schedule view">
        <button type="button" aria-pressed={!weekly} onClick={() => setView('day')}>Day</button>
        <button type="button" aria-pressed={weekly} onClick={() => setView('week')}>Week</button>
      </div>
      <div className="tt-faculty-date-controls">
        <div className="tt-faculty-date-picker">
          <button type="button" aria-label={`Previous ${view}`} disabled={!hasDate} onClick={() => moveDate(-1)}><FiChevronLeft aria-hidden="true" /></button>
          <input aria-label="Schedule date" type="date" value={date} onChange={event => setDate(event.target.value)} />
          <button type="button" aria-label={`Next ${view}`} disabled={!hasDate} onClick={() => moveDate(1)}><FiChevronRight aria-hidden="true" /></button>
        </div>
        <button className="tt-faculty-today" type="button" onClick={() => setDate(localDate())}>Today</button>
      </div>
    </div>

    {showStatus && <div className="tt-faculty-statuses">
      <FacultyScheduleStatus icon={FiClock} label="Current class" entries={current} empty="No current class" current />
      <FacultyScheduleStatus icon={FiArrowUpRight} label="Next class" entries={next ? [next] : []} empty="No upcoming class" />
    </div>}

    <section className="tt-faculty-period" aria-label={weekly ? 'Weekly schedule' : 'Daily schedule'}>
      <header className="tt-faculty-period__heading"><h3>{periodLabel}</h3>{hasDate && <small>Published schedule</small>}</header>
      {weekly ? <TimetableGrid rows={rows} subjects={sources.subjects} inspect={inspect} occupancy /> : rows.length > 0 ? <ul className="tt-faculty-agenda">
        {rows.map(row => {
          const branch = sources.branches.find(item => same(item.id, row.branchId))
          const semester = sources.semesters.find(item => same(item.id, row.semesterId))
          const sessionDepartment = sources.departments.find(item => same(item.id, branch?.departmentId))?.name
          const context = [sessionDepartment !== department && sessionDepartment, branch?.name, semester?.name].filter(Boolean).join(' · ')
          const Item = inspect ? 'button' : 'div'
          return <li key={`${row.timetableId}-${row.id}`}>
            <Item className="tt-faculty-session" {...(inspect && { type: 'button', onClick: () => inspect(row) })}>
              <span className="tt-faculty-session__time">{slotTime(row)}</span>
              <span className="tt-faculty-session__subject"><strong>{subjectLabel(row)}</strong>{context && <small>{context}</small>}</span>
              <span className="tt-faculty-session__location">
                {row.sectionName && <span>{row.sectionName}</span>}
                {row.classroom && <span><FiMapPin aria-hidden="true" />{row.classroom}</span>}
              </span>
              {inspect && <FiArrowUpRight className="tt-faculty-session__arrow" aria-hidden="true" />}
            </Item>
          </li>
        })}
      </ul> : <div className="tt-faculty-empty"><FiCalendar aria-hidden="true" /><p>{hasDate ? 'No published classes on this date.' : 'Select a date to view published classes.'}</p></div>}
    </section>
  </section>
}

// TimetableGrid

const subjectLabel = row => row.subjectName || row.subjectCode || 'Subject unavailable'
const slotTime = row => [row.startTime?.slice(0, 5), row.endTime?.slice(0, 5)].filter(Boolean).join(' – ')

function TimetableCell({ row, inspect, faculty, highlight, lab }) {
  const subject = subjectLabel(row)
  const subjectTitle = row.subjectCode && row.subjectCode !== subject ? `${subject} (${row.subjectCode})` : subject
  const location = [row.classroom || 'Room not assigned', row.sectionName].filter(Boolean).join(' · ')
  const facultyName = row.facultyName || 'Faculty not assigned'
  return <article data-entry-id={row.id} data-session={lab ? 'lab' : 'theory'} className={`tt-class ${highlight === row.id ? 'tt-highlight' : ''}`}>
    <div className="tt-print-slot" aria-hidden="true"><div><strong>{subjectTitle}</strong></div><div>{location}</div><div>{facultyName}</div></div>
    <div className="tt-class-content" data-no-print>
      <button type="button" className="tt-class-details" aria-label={[subjectTitle, slotTime(row), location].filter(Boolean).join(', ')} title={`${subjectTitle} · ${location}`} onClick={() => inspect?.(row)}>
        <strong>{subject}</strong><small>{location}</small>
      </button>
      {faculty ? <button type="button" className="tt-faculty-link" title={facultyName} onClick={() => faculty(row.facultyId)}>{facultyName}</button> : <small className="tt-class-faculty" title={facultyName}>{facultyName}</small>}
    </div>
  </article>
}

const periodKey = slot => [slot.startTime, slot.endTime, periodType(slot)].join('|')

export function TimetableGrid({ rows, periods: configured = [], workingDays, subjects = [], editable = false, add, inspect, occupancy = false, faculty, highlight, clearHighlight }) {
  const days = [...new Set([...(workingDays?.length ? workingDays : DAYS), ...rows.map(row => row.dayOfWeek)])]
  const [selectedDay, setSelectedDay] = useState('MONDAY')
  const [mobileView, setMobileView] = useState('week')
  const root = useRef(null)
  useEffect(() => {
    if (!highlight) return
    const frame = requestAnimationFrame(() => [...(root.current?.querySelectorAll('[data-entry-id]') || [])].find(element => element.dataset.entryId === String(highlight) && element.getClientRects().length)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }))
    return () => cancelAnimationFrame(frame)
  }, [highlight, rows, mobileView])
  const day = rows.find(row => row.id === highlight)?.dayOfWeek || (days.includes(selectedDay) ? selectedDay : days[0])
  const candidates = [...configured.map((row, index) => ({ ...row, name: periodLabel(row, index) })), ...rows.filter(row => !configured.some(period => isTeachingPeriod(period) && overlaps(period, row))).map(row => ({ startTime: row.startTime, endTime: row.endTime, type: 'class', name: 'Class' }))]
  const periods = [...new Map(candidates.map(row => [`${row.startTime.slice(0, 5)}|${row.endTime.slice(0, 5)}|${periodType(row)}`, row])).values()]
    .filter(row => isTeachingPeriod(row) || (!rows.some(entry => overlaps(row, entry)) && !configured.some(period => isTeachingPeriod(period) && overlaps(row, period))))
    .sort((a, b) => (timeMinutes(a.startTime) ?? 1440) - (timeMinutes(b.startTime) ?? 1440))
  if (!periods.length && !editable) return <EmptyState title="No scheduled classes for this selection" message="Choose a timetable or publish a draft for this academic context." />
  const slots = periods.length ? periods : [{ startTime: '', endTime: '', name: 'Period', type: 'class' }]
  const columns = slots.map(slot => {
    const bookings = new Map()
    if (!isTeachingPeriod(slot)) return { slot, bookings, width: 60 }
    let width = 108
    for (const row of rows) {
      if (!overlaps(row, slot) && (row.startTime || slot.startTime)) continue
      const dayRows = bookings.get(row.dayOfWeek) || []
      dayRows.push(row)
      bookings.set(row.dayOfWeek, dayRows)
      width = Math.max(width, Math.min(272, Math.ceil(subjectLabel(row).length * 6.4 + 24)))
    }
    return { slot, bookings, width }
  })
  const dayWidth = 82
  const tableWidth = columns.reduce((total, column) => total + column.width, dayWidth)
  const labSubjects = new Set(subjects.filter(isLabSubject).map(subject => key(subject.id)))
  const empty = (slot, day) => editable ? <>
    <button type="button" className="tt-empty-cell" title="Add class" aria-label={`Add class ${day} ${slot.name} ${slot.startTime.slice(0, 5)}`} onClick={() => add({ dayOfWeek: day, startTime: slot.startTime, endTime: slot.endTime, timetableSlotId: slot.id })}><FiPlus aria-hidden="true" /><span>Free Period</span></button>
    <span className="tt-print-slot" aria-hidden="true">Free Period</span>
  </> : <span className="tt-empty-slot" title={occupancy ? 'No published booking' : undefined}>Free Period</span>
  const card = row => <TimetableCell key={`${row.origin}-${row.id}`} row={row} inspect={inspect} faculty={faculty} highlight={highlight} lab={labSubjects.has(key(row.subjectId)) || isLabSubject({ subjectType: row.entryType })} />
  const agenda = [
    ...rows.filter(row => row.dayOfWeek === day).map(row => ({ startTime: row.startTime, id: `entry-${row.origin}-${row.id}`, content: <div className="tt-agenda-slot"><small>{slotTime(row)}</small>{card(row)}</div> })),
    ...columns.filter(({ slot, bookings }) => !isTeachingPeriod(slot) || !bookings.has(day)).map(({ slot }) => ({ startTime: slot.startTime, id: `period-${slot.id || slot.startTime}-${periodType(slot)}`, content: isTeachingPeriod(slot) ? <div className="tt-agenda-slot"><small>{slot.name} · {slotTime(slot)}</small>{empty(slot, day)}</div> : <div className="tt-agenda-break"><strong>{slot.name}</strong><span>{slotTime(slot)}</span></div> })),
  ].sort((a, b) => timeMinutes(a.startTime) - timeMinutes(b.startTime))
  return <div ref={root} className="tt-grid-container" data-mobile-view={mobileView}>
    {!rows.length && <p className="tt-notice tt-grid-empty-note" role="status">{editable ? 'No classes have been scheduled yet. Add a class or use Generate Missing to fill this draft.' : 'No scheduled classes were returned for this timetable.'}</p>}
    <div className="tt-mobile-views" role="group" aria-label="Timetable layout" data-no-print>
      <button type="button" className="tt-button" aria-pressed={mobileView === 'week'} onClick={() => setMobileView('week')}>Weekly grid</button>
      <button type="button" className="tt-button" aria-pressed={mobileView === 'day'} onClick={() => setMobileView('day')}>Day agenda</button>
    </div>
    <div className="tt-grid-scroll" tabIndex={0} role="region" aria-label="Weekly timetable grid"><table className="tt-week tt-inter-grid" style={{ '--tt-grid-width': `${tableWidth}px` }}>
      <caption>Weekly timetable</caption>
      <colgroup><col style={{ width: `${dayWidth / tableWidth * 100}%` }} />{columns.map(({ slot, width }) => <col key={periodKey(slot)} style={{ width: `${width / tableWidth * 100}%` }} />)}</colgroup>
      <thead><tr><th scope="col">Day</th>{slots.map(slot => <th scope="col" key={periodKey(slot)} data-period-type={periodType(slot)}><span title={slot.name}>{slot.name}</span>{slotTime(slot) && <small>{slot.startTime.slice(0, 5)}<span> – </span>{slot.endTime.slice(0, 5)}</small>}</th>)}</tr></thead>
      <tbody>{days.map(day => <tr key={day}>
        <th scope="row">{day.slice(0, 1) + day.slice(1).toLowerCase()}</th>
        {columns.map(({ slot, bookings }) => {
          if (!isTeachingPeriod(slot)) return <td key={periodKey(slot)} className="tt-inter-break" data-period-type={periodType(slot)}><span title={slot.name}>{slot.name}</span></td>
          const matching = bookings.get(day)
          return <td key={periodKey(slot)}>{matching ? matching.map(card) : empty(slot, day)}</td>
        })}
      </tr>)}</tbody>
    </table></div>
    <div className="tt-day-view" data-no-print><div className="tt-day-tabs" role="group" aria-label="Schedule Day">{days.map(value => <button key={value} className={value === day ? 'active' : ''} aria-pressed={value === day} onClick={() => { setSelectedDay(value); clearHighlight?.() }}>{value.slice(0, 3)}</button>)}</div>{agenda.map(item => <div key={item.id}>{item.content}</div>)}{!rows.some(row => row.dayOfWeek === day) && <p>No classes for this day.</p>}</div>
  </div>
}

// TimetableComponents

function TimetableSelect({ label, value, options, onChange, disabled = false, required = false }) {
  return <div className="tt-field"><span>{label}{required && ' *'}</span><SearchableSelect label={label} value={value} options={options} onChange={onChange} disabled={disabled} required={required} placeholder={`Select ${label.toLowerCase()}`} /></div>
}

export function ScheduleDialog({ initial, table, sources, entries, save, remove, close, readOnly = false }) {
  const [form, setForm] = useState({ subjectId: '', facultyId: '', dayOfWeek: table.planning?.calendar.workingDays[0] || 'MONDAY', startTime: '', endTime: '', classroom: '', entryType: '', ...initial })
  const originalForm = useRef(form)
  const [discardOpen, setDiscardOpen] = useState(false)
  const closeEditor = () => {
    if (readOnly || JSON.stringify(form) === JSON.stringify(originalForm.current)) close()
    else setDiscardOpen(true)
  }
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [confirmRemove, setConfirmRemove] = useState(false)
  const [mode, setMode] = useState('edit')
  const subjects = eligibleSubjects(sources.subjects, table).filter(row => table.planning?.requirements?.[key(row.id)]?.selected !== false)
  const faculty = eligibleFaculty(sources.faculty, sources.allocations, form.subjectId, table)
  const conflicts = conflictsFor({ ...form, calendar: table.planning?.calendar, sectionId: table.sectionId }, entries)
  const suggestions = conflicts.length && table.planning ? availableSlots(form, table, sources, entries) : []
  const planErrors = entryPlanningErrors(form, table.planning, sources, table, entries)
  const requirement = subjectRequirements(sources, table, table.planning?.requirements).find(item => same(item.subject.id, form.subjectId))
  const sessions = periodSessions(table.planning?.periods || [], requirement?.blockSize || 1).map(block => ({ id: block[0].id, name: `${block.map(periodLabel).join(' + ')} | ${block[0].startTime.slice(0, 5)}-${block.at(-1).endTime.slice(0, 5)}`, startTime: block[0].startTime, endTime: block.at(-1).endTime }))
  const rooms = roomOptions(sources, entries).filter(room => (!table.planning || table.planning.rooms.includes(room.value)) && (!requirement || suitableRoom(requirement.subject, room, table)))
  const change = (field, value) => { setForm(old => ({ ...old, [field]: value, ...(field === 'subjectId' ? { facultyId: '', classroom: '', roomId: '' } : {}) })); setError(''); setConfirmRemove(false) }
  const execute = async action => { setBusy(true); setError(''); try { await action(); close() } catch (reason) { if(reason.committed) close(); else setError(reason.message || 'Unable to save this schedule.') } finally { setBusy(false) } }
  const label = (list, id) => list.find(row => same(row.id, id))?.name || 'Unavailable'
  const details = readOnly || mode === 'details'
  const title = details ? 'Schedule details' : mode === 'move' ? 'Move schedule' : form.id ? 'Edit schedule' : 'Add Class'
  return <><WorkspaceDrawer title={title} subtitle={table.name || table.timetableName} busy={busy} close={closeEditor} className="tt-schedule-dialog">
    {details ? <div className="tt-dialog-body"><dl>{[['Subject', label(sources.subjects, form.subjectId)], ['Faculty', label(sources.faculty, form.facultyId)], ['Day', form.dayOfWeek], ['Period', sessions.find(session => session.startTime === form.startTime && session.endTime === form.endTime)?.name || 'Not supplied'], ['Time', `${form.startTime || 'Unavailable'} – ${form.endTime || 'Unavailable'}`], ['Classroom / Lab', form.classroom || 'Not assigned'], ['Source', table.publicationStatus === 'published' ? 'Published timetable' : 'Backend draft']].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>{readOnly ? <p>This schedule is read-only. Published periods preserve history; draft changes require timetable edit permission.</p> : <div className="tt-actions"><button className="tt-button tt-primary" onClick={() => setMode('edit')}>Edit</button><button className="tt-button" onClick={() => setMode('move')}>Move</button><button className="tt-button tt-danger" disabled={busy} onClick={() => confirmRemove ? execute(() => remove(form.id)) : setConfirmRemove(true)}>{confirmRemove ? 'Confirm removal' : 'Remove class'}</button></div>}{error && <p className="tt-error" role="alert">{error}</p>}</div> : <form onSubmit={event => { event.preventDefault(); if (!conflicts.length && !planErrors.length) execute(() => save(form)) }}>
      <div className="tt-dialog-body">{form.id && <p>To move this class, choose another day or teaching period. Every change is checked for conflicts before saving.</p>}<div className="tt-form-grid"><TimetableSelect label="Subject" value={form.subjectId} options={subjects.map(row => ({ ...row, name: `${row.subjectCode || ''} · ${row.name}` }))} onChange={value => { change('subjectId', value); setForm(old => ({ ...old, entryType: subjects.find(row => same(row.id, value))?.subjectType || '' })) }} disabled={busy || mode === 'move'} /><TimetableSelect label="Faculty" value={form.facultyId} options={faculty} onChange={value => change('facultyId', value)} disabled={busy || !form.subjectId || mode === 'move'} /><TimetableSelect label="Day" value={form.dayOfWeek} options={table.planning?.calendar.workingDays || [...DAYS, 'SUNDAY']} onChange={value => change('dayOfWeek', value)} disabled={busy} />
        {table.planning ? <TimetableSelect label="Classroom / Lab" value={rooms.find(room => form.roomId && room.roomId ? same(room.roomId, form.roomId) : room.classroom === form.classroom)?.value || ''} options={rooms} disabled={busy || mode === 'move'} onChange={value => { const room = rooms.find(row => row.value === value); setForm(old => ({ ...old, classroom: room?.classroom || '', roomId: room?.roomId || '' })) }} /> : <label className="tt-field"><span>Classroom / Lab</span><input required maxLength={120} value={form.classroom} disabled={busy} onChange={event => change('classroom', event.target.value)} /></label>}
        <TimetableSelect label="Period" value={sessions.find(session => session.startTime.slice(0, 5) === form.startTime.slice(0, 5) && session.endTime.slice(0, 5) === form.endTime.slice(0, 5))?.id || ''} options={sessions} disabled={busy} onChange={value => { const period = sessions.find(row => same(row.id, value)); if (period) setForm(old => ({ ...old, timetableSlotId: period.id, startTime: period.startTime, endTime: period.endTime })) }} />
        <label className="tt-field"><span>Subject Type</span><input value={subjects.find(row => same(row.id, form.subjectId))?.subjectType || form.entryType || 'Not supplied'} readOnly /></label></div>
        {!subjects.length && <p className="tt-notice">No active API subjects match this academic mapping. Local sample subjects cannot be used as backend subject IDs.</p>}
        {form.subjectId && !faculty.length && <p className="tt-notice">No active faculty allocation exists for this subject and academic context.</p>}

        {conflicts.length > 0 && <div className="tt-error" role="alert">{conflicts.map(row => <p key={key(row.id)}>{row.message}</p>)}</div>}
        {suggestions.length > 0 && <section><h3>Suggested available slots</h3>{suggestions.map(row => <button type="button" className="tt-button" key={`${row.dayOfWeek}-${row.startTime}`} onClick={() => setForm(row)}>{row.dayOfWeek} {row.startTime.slice(0, 5)} - {row.endTime.slice(0, 5)}</button>)}</section>}
        {form.id && mode !== 'move' && <button type="button" className="tt-button" onClick={() => setMode('move')}>Move class</button>}
        {planErrors.length > 0 && <div className="tt-planning-help">{planErrors.map(message => <p key={message}>{message}</p>)}</div>}
        {error && <p className="tt-error" role="alert">{error}</p>}
      </div><footer>{form.id && <button type="button" className="tt-button tt-danger" disabled={busy} onClick={() => confirmRemove ? execute(() => remove(form.id)) : setConfirmRemove(true)}>{confirmRemove ? 'Confirm removal' : 'Remove class'}</button>}<button type="button" className="tt-button" disabled={busy} onClick={closeEditor}>Cancel</button><button className="tt-button tt-primary" disabled={busy || Boolean(conflicts.length) || Boolean(planErrors.length) || !form.subjectId || !form.facultyId}>{busy ? 'Saving...' : 'Save Draft Entry'}</button></footer>
    </form>}
  </WorkspaceDrawer>
    {discardOpen && <TimetableDiscardDialog title="Discard unsaved class edits?" onCancel={() => setDiscardOpen(false)} onDiscard={close}>
      {form.id ? 'Closing the editor will discard your changes to this class.' : 'Closing the editor will discard this new class.'}
    </TimetableDiscardDialog>}
  </>
}

function TimetableDiscardDialog({ title, children, onCancel, onDiscard }) {
  const descriptionId = useId()
  const keepEditing = useRef(null)
  return <ViewDialog
    title={title}
    className="tt-discard-dialog"
    role="alertdialog"
    descriptionId={descriptionId}
    initialFocusRef={keepEditing}
    icon={FiAlertTriangle}
    maxWidth="460px"
    showExport={false}
    onClose={onCancel}
    footerContent={<>
      <button ref={keepEditing} type="button" className="erp-btn erp-btn--secondary" onClick={onCancel}>Keep editing</button>
      <button type="button" className="erp-btn erp-btn--danger" onClick={onDiscard}>Discard changes</button>
    </>}
  >
    <p id={descriptionId}>{children}</p>
  </ViewDialog>
}

// WorkspaceDrawer
// Shared focus handling for timetable drawers and compact confirmations.
function WorkspaceDrawer({ title, subtitle, icon, close, busy = false, modal = false, children, footer, className, maxWidth = modal ? '560px' : '1100px' }) {
  return <ViewDialog title={title} subtitle={subtitle} icon={icon} onClose={close} busy={busy} showExport={false} hideFooter={!footer} footerActions={footer} maxWidth={maxWidth} className={className}><div className="tt-drawer-content">{children}</div></ViewDialog>
}
