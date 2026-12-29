import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiBookOpen, FiCalendar, FiCheckCircle, FiClock, FiInfo, FiRefreshCw, FiSend, FiStar, FiUsers, FiX } from 'react-icons/fi'
import { electiveManagementApi, profileApi } from '../../api/apiEndpoints'
import './student-electives.css'

const dateKey = value => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date)
}
const prettyDate = value => {
  const key = dateKey(value)
  if (!key) return 'Not configured'
  const date = new Date(`${key}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? 'Not configured' : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
}
const value = (...values) => values.find(item => item !== undefined && item !== null && String(item).trim() !== '')
const groupId = row => row?.electiveGroupId ?? row?.groupId ?? row?.id
const subjectId = row => row?.subjectId ?? row?.id
const selectionDateStatus = (group, today) => {
  const start = dateKey(group?.selectionStartDate)
  const end = dateKey(group?.selectionEndDate)
  const active = ['open', 'active', 'published'].includes(String(group?.status ?? '').toLowerCase()) || Number(group?.status) === 1
  if (!active) return { label: 'Closed', open: false, message: 'This elective group is not open for student selection.' }
  if (start && today < start) return { label: 'Not started', open: false, message: `Preferences open on ${prettyDate(start)}.` }
  if (end && today > end) return { label: 'Closed', open: false, message: `The selection period ended on ${prettyDate(end)}.` }
  return { label: 'Open', open: true, message: end ? `Submit your choices by ${prettyDate(end)}.` : 'The selection period is open.' }
}

export default function StudentElectives() {
  const [profile, setProfile] = useState(null)
  const [groups, setGroups] = useState([])
  const [activeGroupId, setActiveGroupId] = useState('')
  const [subjects, setSubjects] = useState([])
  const [selections, setSelections] = useState([])
  const [chosen, setChosen] = useState([])
  const [detail, setDetail] = useState(null)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async (preferredGroupId = '') => {
    setLoading(true); setError(''); setNotice('')
    try {
      const student = await profileApi.getProfile()
      const studentId = value(student?.studentId, student?.id)
      if (!studentId || !/^\d+$/.test(String(studentId))) throw new Error('Your student profile is not linked to an elective record yet. Contact your college administrator.')
      const [allGroups, savedSelections] = await Promise.all([
        electiveManagementApi.getGroups(),
        electiveManagementApi.getStudentSelections(studentId),
      ])
      const matchesStudent = (allGroups || []).filter(group => ['courseId', 'branchId', 'semesterId', 'academicYearId'].every(key => {
        const studentValue = student?.[key] ?? student?.academic?.[key]
        return studentValue != null && String(studentValue) === String(group?.[key])
      }))
      const groupsWithSubjects = await Promise.all(matchesStudent.map(async group => {
        try { return { ...group, subjects: await electiveManagementApi.getGroupSubjects(groupId(group)) } }
        catch { return { ...group, subjects: [], subjectsUnavailable: true } }
      }))
      const activeGroups = groupsWithSubjects.filter(group => ['open', 'active', 'published'].includes(String(group.status ?? '').toLowerCase()) || Number(group.status) === 1)
      setProfile(student)
      setGroups(activeGroups)
      setSelections(savedSelections || [])
      const selectedGroup = activeGroups.find(row => String(groupId(row)) === String(preferredGroupId)) || activeGroups[0]
      setActiveGroupId(String(groupId(selectedGroup) ?? ''))
      const prior = (savedSelections || []).filter(row => String(row.electiveGroupId ?? row.groupId) === String(groupId(selectedGroup)))
      const priorIds = prior.map(row => String(subjectId(row))).filter(Boolean)
      const draftKey = `student-elective-draft:${studentId}:${groupId(selectedGroup)}`
      let draftIds = []
      try { draftIds = JSON.parse(localStorage.getItem(draftKey) || '[]') } catch { draftIds = [] }
      setSubjects(selectedGroup?.subjects || [])
      const currentSubjectIds = new Set((selectedGroup?.subjects || []).map(row => String(subjectId(row))))
      setChosen(priorIds.length ? priorIds : Array.isArray(draftIds) ? draftIds.map(String).filter(id => currentSubjectIds.has(id)).slice(0, Number(selectedGroup?.maxSelections ?? selectedGroup?.maximumSelection ?? 1) || 1) : [])
    } catch (reason) {
      setProfile(null); setGroups([]); setSubjects([]); setSelections([]); setChosen([])
      setError(reason?.message || 'Unable to load your elective options. Please try again.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load, attempt])

  const group = groups.find(row => String(groupId(row)) === String(activeGroupId)) || groups[0]
  const today = dateKey(new Date())
  const windowState = selectionDateStatus(group, today)
  const maximum = Math.max(1, Number(group?.maxSelections ?? group?.maximumSelection ?? group?.maximumSelections ?? 1) || 1)
  const savedForGroup = useMemo(() => selections.filter(row => String(row.electiveGroupId ?? row.groupId) === String(groupId(group))), [selections, group])
  const isSubmitted = savedForGroup.length > 0
  const ordered = useMemo(() => chosen.map(id => subjects.find(row => String(subjectId(row)) === String(id))).filter(Boolean), [chosen, subjects])
  const draftKey = profile ? `student-elective-draft:${value(profile.studentId, profile.id)}:${groupId(group)}` : ''
  const chooseGroup = nextId => {
    const nextGroup = groups.find(row => String(groupId(row)) === String(nextId))
    if (!nextGroup) return
    setActiveGroupId(String(nextId)); setSubjects(nextGroup.subjects || [])
    const saved = selections.filter(row => String(row.electiveGroupId ?? row.groupId) === String(nextId))
    const savedIds = saved.map(row => String(subjectId(row))).filter(Boolean)
    let draftIds = []
    try { draftIds = JSON.parse(localStorage.getItem(`student-elective-draft:${value(profile?.studentId, profile?.id)}:${nextId}`) || '[]') } catch { draftIds = [] }
    const ids = new Set((nextGroup.subjects || []).map(row => String(subjectId(row))))
    setChosen(savedIds.length ? savedIds : Array.isArray(draftIds) ? draftIds.map(String).filter(id => ids.has(id)).slice(0, Number(nextGroup.maxSelections ?? nextGroup.maximumSelection ?? 1) || 1) : [])
    setNotice('')
  }

  const toggle = id => {
    setNotice('')
    const key = String(id)
    setChosen(current => current.includes(key) ? current.filter(item => item !== key) : current.length >= maximum ? current : [...current, key])
  }
  const setRank = (id, rank) => {
    const from = chosen.indexOf(String(id))
    const to = Number(rank) - 1
    if (from < 0 || to < 0) return
    const next = [...chosen]
    next.splice(from, 1)
    next.splice(to, 0, String(id))
    setChosen(next)
  }
  const saveDraft = () => {
    try { localStorage.setItem(draftKey, JSON.stringify(chosen)); setNotice('Draft saved on this device. You can return before the selection deadline.') }
    catch { setNotice('This browser could not save your draft. Keep this page open until you submit.') }
  }
  const submit = async () => {
    if (!group || !windowState.open || isSubmitted || !chosen.length) return
    setSaving(true); setError(''); setNotice(''); setConfirmSubmit(false)
    try {
      const studentId = value(profile?.studentId, profile?.id)
      for (const id of chosen) {
        await electiveManagementApi.createStudentSelection(studentId, {
          electiveGroupId: Number(groupId(group)), subjectId: Number(id),
          academicYearId: Number(group.academicYearId), semesterId: Number(group.semesterId),
        })
      }
      try { localStorage.removeItem(draftKey) } catch { /* Draft storage is optional. */ }
      setNotice('Your elective selection was submitted successfully.')
      await load(groupId(group))
    } catch (reason) {
      setError(reason?.message || 'Some preferences could not be submitted. Refresh to check which selections were saved.')
    } finally { setSaving(false) }
  }

  if (loading) return <main className="portal-page student-dashboard student-electives"><section className="student-electives-state" role="status"><span className="student-electives-spinner" />Loading your elective options…</section></main>
  return <main className="portal-page student-dashboard student-electives">
    <header className="student-electives-heading">
      <div><p className="student-electives-eyebrow">ACADEMIC WORKSPACE</p><h1><FiStar aria-hidden="true" /> My Electives</h1><p>Select your preferred elective subjects for the current academic period.</p></div>
      <div className={`student-electives-window is-${windowState.label.toLowerCase().replace(' ', '-')}`}><FiCalendar aria-hidden="true" /><span><small>Selection period</small><strong>{prettyDate(group?.selectionStartDate)} – {prettyDate(group?.selectionEndDate)}</strong><small>{windowState.open && dateKey(group?.selectionEndDate) ? `${Math.max(0, Math.ceil((Date.parse(`${dateKey(group.selectionEndDate)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000))} days remaining` : windowState.message}</small></span><b>{windowState.label}</b></div>
    </header>
    {error && <div className="student-electives-alert is-error" role="alert">{error}<button type="button" onClick={() => setAttempt(value => value + 1)}><FiRefreshCw /> Retry</button></div>}
    {notice && <div className="student-electives-alert is-success" role="status"><FiCheckCircle />{notice}</div>}
    {!error && !group && <section className="student-electives-state"><FiBookOpen /><h2>No elective selection is open</h2><p>Published electives matching your current course, branch, year and semester will appear here.</p><button type="button" onClick={() => setAttempt(value => value + 1)}><FiRefreshCw /> Refresh</button></section>}
    {group && <>
      <section className="student-electives-facts" aria-label="Academic information">
        {[[FiCalendar, 'Academic year', value(profile?.academicYearName, profile?.academicYear, group.academicYearName, group.academicYear, 'Not available')], [FiBookOpen, 'College', value(profile?.collegeName, profile?.college, 'Not available')], [FiUsers, 'Department', value(profile?.departmentName, profile?.department, group.departmentName, 'Not available')], [FiBookOpen, 'Course / branch', [value(profile?.courseName, profile?.course), value(profile?.branchName, profile?.branch)].filter(Boolean).join(' · ') || 'Not available'], [FiStar, 'Semester', value(profile?.semesterName, profile?.semester, group.semesterName, group.semester, 'Not available')], [FiBookOpen, 'Elective group', value(group.groupName, group.groupCode, 'Not specified')], [FiCheckCircle, 'Selection limit', `${maximum} ${maximum === 1 ? 'subject' : 'subjects'}`]].map(([Icon, label, content]) => <article key={label}><Icon aria-hidden="true" /><span><small>{label}</small><strong>{content}</strong></span></article>)}
      </section>
      <div className="student-electives-layout">
        <section className="student-electives-list">
          <header className="student-electives-section-heading"><div><h2>Available electives</h2>{groups.length > 1 ? <label className="student-electives-group-select"><span>Elective group</span><select aria-label="Elective group" value={String(groupId(group))} onChange={event => chooseGroup(event.target.value)}>{groups.map(row => <option key={groupId(row)} value={groupId(row)}>{row.groupName || row.groupCode || `Group ${groupId(row)}`}</option>)}</select></label> : <p>{group.groupName || group.groupCode || 'Your eligible elective group'}</p>}</div><span>{subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}</span></header>
          {!windowState.open && <p className="student-electives-period-note"><FiClock />{windowState.message}</p>}
          {group.subjectsUnavailable && <p className="student-electives-alert is-error" role="alert">Elective subjects could not be loaded. Try refreshing the page.</p>}
          {!group.subjectsUnavailable && !subjects.length && <p className="student-electives-state">No subjects have been published for this elective group yet.</p>}
          <div className="student-elective-cards">{subjects.map((subject, index) => {
            const id = String(subjectId(subject))
            const checked = chosen.includes(id)
            const faculty = value(subject.facultyName, subject.faculty?.fullName, subject.faculty?.name, subject.teacherName)
            return <article className={`student-elective-card${checked ? ' is-selected' : ''}`} key={id || index}>
              <label className="student-elective-check"><input type="checkbox" checked={checked} disabled={!windowState.open || isSubmitted || (!checked && chosen.length >= maximum)} onChange={() => toggle(id)} /><span className="student-elective-checkmark"><FiCheckCircle /></span><span className="student-elective-card-copy"><strong>{value(subject.subjectName, subject.name, 'Elective subject')}</strong><small>{value(subject.subjectCode, subject.code, 'Code not provided')} · {value(subject.credits, group.credits, 'Credits not listed')} credits</small></span></label>
              <div className="student-elective-card-meta"><span>{faculty ? `Faculty: ${faculty}` : 'Faculty to be announced'}</span>{value(subject.capacity, subject.totalCapacity) != null && <span>Capacity: {value(subject.capacity, subject.totalCapacity)}</span>}{value(subject.availableSeats, subject.seatsAvailable) != null && <span>Seats: {value(subject.availableSeats, subject.seatsAvailable)} available</span>}</div>
              <div className="student-elective-card-actions"><button type="button" className="student-elective-details" onClick={() => setDetail(subject)}><FiInfo /> Details</button>{checked && <label className="student-elective-rank">Preference <select aria-label={`Preference for ${value(subject.subjectName, subject.name, 'subject')}`} value={chosen.indexOf(id) + 1} onChange={event => setRank(id, event.target.value)} disabled={!windowState.open || isSubmitted}>{chosen.map((_, rank) => <option key={rank + 1} value={rank + 1}>{rank + 1}</option>)}</select></label>}</div>
            </article>
          })}</div>
          {isSubmitted && <p className="student-electives-period-note"><FiCheckCircle />Your selections have been submitted. Contact your department if you need to make a correction.</p>}
          <div className="student-electives-actions"><span>{chosen.length} of {maximum} selected</span><button type="button" onClick={saveDraft} disabled={!windowState.open || isSubmitted || saving}>Save draft</button><button type="button" className="is-primary" onClick={() => setConfirmSubmit(true)} disabled={!windowState.open || isSubmitted || saving || !chosen.length}>{saving ? 'Submitting…' : isSubmitted ? 'Submitted' : <><FiSend /> Submit preferences</>}</button></div>
        </section>
        <aside className="student-electives-aside"><section className="student-electives-instructions"><h2><FiInfo /> Important instructions</h2><ul><li>Choose up to {maximum} subject{maximum === 1 ? '' : 's'} from the available electives.</li><li>Use the preference controls to arrange your choices.</li><li>Selections are available only during the open period.</li><li>Once submitted, contact your department for corrections.</li></ul><p>{windowState.message}</p></section>
          <section className="student-electives-summary"><h2>Your selection summary</h2><dl><div><dt>Selected preferences</dt><dd>{ordered.length ? ordered.map((row, index) => `${index + 1}. ${value(row.subjectName, row.name, 'Elective')}`).join(' · ') : 'None selected'}</dd></div><div><dt>Submission status</dt><dd><span className={`student-electives-status${isSubmitted ? ' is-submitted' : ''}`}>{isSubmitted ? 'Submitted' : 'Pending'}</span></dd></div>{isSubmitted && <div><dt>Submitted on</dt><dd>{prettyDate(savedForGroup[0]?.selectionDate ?? savedForGroup[0]?.createdAt)}</dd></div>}<div><dt>Selection deadline</dt><dd>{prettyDate(group.selectionEndDate)}</dd></div></dl></section></aside>
      </div>
    </>}
    {detail && <div className="student-electives-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDetail(null) }}><section className="student-electives-modal" role="dialog" aria-modal="true" aria-labelledby="student-elective-detail-title"><button type="button" className="student-electives-modal-close" onClick={() => setDetail(null)} aria-label="Close details"><FiX /></button><p className="student-electives-eyebrow">ELECTIVE DETAILS</p><h2 id="student-elective-detail-title">{value(detail.subjectName, detail.name, 'Elective subject')}</h2><p className="student-electives-modal-code">{value(detail.subjectCode, detail.code, 'Subject code unavailable')}</p><dl><div><dt>Credits</dt><dd>{value(detail.credits, group?.credits, 'Not listed')}</dd></div><div><dt>Faculty</dt><dd>{value(detail.facultyName, detail.faculty?.fullName, detail.faculty?.name, 'To be announced')}</dd></div><div><dt>Description</dt><dd>{value(detail.description, detail.subjectDescription, 'No description has been provided.')}</dd></div><div><dt>Prerequisites</dt><dd>{value(detail.prerequisites, detail.prerequisite, 'Not specified')}</dd></div><div><dt>Syllabus</dt><dd>{value(detail.syllabus, detail.syllabusOverview, 'Syllabus details have not been provided.')}</dd></div></dl><button type="button" className="is-primary" onClick={() => setDetail(null)}>Close</button></section></div>}
    {confirmSubmit && <div className="student-electives-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmSubmit(false) }}><section className="student-electives-modal" role="dialog" aria-modal="true" aria-labelledby="student-elective-confirm-title"><button type="button" className="student-electives-modal-close" onClick={() => setConfirmSubmit(false)} aria-label="Close confirmation"><FiX /></button><p className="student-electives-eyebrow">FINAL REVIEW</p><h2 id="student-elective-confirm-title">Submit your preferences?</h2><p className="student-electives-modal-code">Review the selected subjects before sending them to your department.</p><ol className="student-electives-confirm-list">{ordered.map((row, index) => <li key={subjectId(row)}><b>Preference {index + 1}</b><span>{value(row.subjectName, row.name, 'Elective subject')}</span><small>{value(row.subjectCode, row.code, '')}</small></li>)}</ol><div className="student-electives-modal-actions"><button type="button" onClick={() => setConfirmSubmit(false)}>Keep editing</button><button type="button" className="is-primary" disabled={saving} onClick={() => void submit()}>{saving ? 'Submitting…' : 'Confirm submission'}</button></div></section></div>}
  </main>
}
