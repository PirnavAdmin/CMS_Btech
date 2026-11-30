import { COURSE_DEPARTMENT, isCourseDepartment } from '../../utils/departmentType'
import { useEffect, useRef, useState } from 'react'
import ViewDialog from '../../components/ViewDialog'
import { DepartmentManagement } from '../admin-management/AdminManagement'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { createCourse, updateCourse, getCourses, getProgramPreferences, createBranch, updateBranch, getBranches, createDepartment, getDepartments, getSemesters, createSemester, updateSemester } from '../../auth/collegeApi'
import { semesterStructure } from '../../services/branchSemesterWorkflow'
import eventBus, { ERP_EVENTS } from '../../services/eventBus'
import { rememberCreated } from '../../utils/newestFirst'
import { deriveLifecycleStatus } from '../../utils/semesterUtils'
import { belongsToCollege, entityId, records, saveSemesterSchedules, validateSemesterSchedules, scheduleYear } from './programCreation'
import bundledPreferences from '../../../../Backend/Configuration/programPreferences.json'
import './ProgramCreationWizard.css'

const emptyBranch = { name: '', code: '', departmentId: '', status: '', intakeCapacity: '' }
const newChoice = '__new'
const emptyProgram = { name: '', code: '', durationYears: '', totalSemesters: '', type: '', status: '' }
const steps = ['Program Details', 'Department', 'Branch', 'Semester Schedule', 'Review & Submit']
const codeOf = (row, kind) => String(row[kind + 'Code'] ?? row.code ?? '').trim().toUpperCase()
const nameOf = (row, kind) => row[kind + 'Name'] ?? row.name ?? ''
const preferenceCode = value => value.toUpperCase().replace(/[^A-Z0-9]/g, '')
const departmentNameKey = name => name.trim().toLowerCase()
const findPreferenceDepartment = (rows, preference) =>
  rows.find(row => departmentNameKey(nameOf(row, 'department')) === departmentNameKey(preference.name))
const message = error => error?.response?.data?.message || error.message || 'Unable to save. Your entries are retained.'

export default function ProgramCreationWizard({ collegeId, departments: initialDepartments, courses, academicYears, selectedAcademicYearId, onClose, onComplete, currentCollege }) {
  const { canAction } = useScreenAccess()
  const [step, setStep] = useState(0)
  const [program, setProgram] = useState(emptyProgram)
  const [programChoice, setProgramChoice] = useState('')
  const existingChoice = Boolean(programChoice && programChoice !== 'new' && !programChoice.startsWith('preference:'))
  const [departmentId, setDepartmentId] = useState('')
  const [departmentCode, setDepartmentCode] = useState('')
  const [departments, setDepartments] = useState(initialDepartments.filter(isCourseDepartment))
  const [addingDepartment, setAddingDepartment] = useState(false)
  const [branches, setBranches] = useState([])
  const [branch, setBranch] = useState(emptyBranch)
  const [editingBranch, setEditingBranch] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [catalog, setCatalog] = useState(null)
  const lock = useRef(false)
  const courseId = useRef(null)
  const attemptedCourse = useRef(false)
  const attemptedBranches = useRef(new Set())
  const branchIds = useRef(new Map())
  const savedProgramPayload = useRef('')
  const savedBranchPayloads = useRef(new Map())
  const body = useRef(null)
  useEffect(() => {
    let active = true
    const acceptCatalog = (groups, bundled = false) => {
      if (active) setCatalog(current => current ?? { groups, bundled })
    }
    const fallback = setTimeout(() => acceptCatalog(bundledPreferences, true), 5000)
    Promise.resolve().then(getProgramPreferences).then(response => {
      const groups = records(response)
      if (!groups.length || !groups.every(group => Array.isArray(group?.programs) &&
        group.programs.every(program => Array.isArray(program?.departments) &&
          program.departments.every(department => Array.isArray(department?.branches))))) {
        throw new Error('Invalid program catalog')
      }
      acceptCatalog(groups)
    }).catch(() => {
      acceptCatalog(bundledPreferences, true)
    }).finally(() => clearTimeout(fallback))
    return () => {
      active = false
      clearTimeout(fallback)
    }
  }, [])
  const programPreferences = catalog?.groups ?? []
  const preferredPrograms = programPreferences.flatMap(group => group.programs)
  const collegeCourses = courses.filter(row => belongsToCollege(row, collegeId))
  const catalogProgram = preferredPrograms.find(preference => programChoice === `preference:${preference.code}` ||
    (existingChoice && preference.code === preferenceCode(program.code)))
  const catalogDepartment = catalogProgram?.departments.find(department => department.code === departmentCode)
  const otherDepartments = departments.filter(row =>
    (!departmentCode && String(entityId(row, 'department')) === departmentId) ||
    !catalogProgram?.departments.some(preference => findPreferenceDepartment([row], preference)))
  const preferencesWithSavedCourses = new Map(preferredPrograms.map(preference => [
    preference.code, collegeCourses.filter(row => preferenceCode(codeOf(row, 'course')) === preference.code),
  ]))
  const preferredCourseIds = new Set([...preferencesWithSavedCourses.values()].flat().map(row => entityId(row, 'course')))
  const otherSavedCourses = collegeCourses.filter(row => !preferredCourseIds.has(entityId(row, 'course')))
  const years = academicYears.filter(row => belongsToCollege(row, collegeId))
  const mappedBranches = branches.map(row => ({ ...row, terms: row.terms.map(term => ({ ...term,
    academicYearId: scheduleYear(term, years, selectedAcademicYearId), status: term.startDate && term.endDate ? '1' : '0',
  })) }))
  const assertScope = () => { if (String(currentCollege.current) !== String(collegeId)) throw new Error('College changed. Return to the original college to finish this program.') }
  const run = async action => {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { assertScope(); await action() } catch (reason) {
      setError(message(reason))
      if (body.current) body.current.scrollTop = 0
    } finally { lock.current = false; setBusy(false) }
  }
  const go = value => { setStep(value); setError(''); if (body.current) body.current.scrollTop = 0 }
  const chooseProgram = choice => {
    setProgramChoice(choice)
    setError('')
    setDepartmentCode('')
    if (!choice || choice === 'new' || choice.startsWith('preference:')) {
      const preference = preferredPrograms.find(row => choice === `preference:${row.code}`)
      courseId.current = null
      setDepartmentId('')
      setProgram(preference
        ? { name: preference.name, code: preference.code, durationYears: preference.durationYears, totalSemesters: preference.totalSemesters, type: preference.type, status: 'Active' }
        : emptyProgram)
      return
    }
    const saved = collegeCourses.find(row => String(entityId(row, 'course')) === choice)
    courseId.current = entityId(saved, 'course')
    setProgram({ name: nameOf(saved, 'course'), code: codeOf(saved, 'course'), durationYears: saved.durationYears ?? saved.duration ?? '', totalSemesters: saved.totalSemesters ?? '', type: saved.courseType ?? '', status: saved.status === true || ['1', 'active'].includes(String(saved.status).toLowerCase()) ? 'Active' : 'Inactive' })
    const savedDepartment = String(saved.departmentId ?? saved.DepartmentId ?? '')
    const mappedDepartment = departments.find(row => String(entityId(row, 'department')) === savedDepartment)
    const preference = preferredPrograms.find(row => preferenceCode(codeOf(saved, 'course')) === row.code)
    setDepartmentId(mappedDepartment ? savedDepartment : '')
    setDepartmentCode(preference?.departments.find(row => findPreferenceDepartment(mappedDepartment ? [mappedDepartment] : [], row))?.code ?? '')
  }
  const validateProgram = () => {
    if (!program.name.trim() || !program.code.trim() || !program.type || !program.status) throw new Error('Enter the program name, code, academic level and status.')
    semesterStructure(program)
    if (courses.some(row => belongsToCollege(row, collegeId) && codeOf(row, 'course') === program.code.trim().toUpperCase() && String(entityId(row, 'course')) !== String(courseId.current))) throw new Error('This program code already exists for this college. Edit the saved program to add branches.')
  }
  const saveCatalogDepartment = async () => {
    if (!catalogDepartment) throw new Error('Select a department for this program.')
    const loadDepartments = async () => {
      const rows = records(await getDepartments({ collegeId })).filter(row => belongsToCollege(row, collegeId))
      assertScope()
      return rows
    }
    const rows = await loadDepartments()
    let saved = findPreferenceDepartment(rows, catalogDepartment)
    if (!saved) {
      const codeOwner = rows.find(row => codeOf(row, 'department') === catalogDepartment.code)
      if (codeOwner) throw new Error(`Department code ${catalogDepartment.code} is already used by ${nameOf(codeOwner, 'department')}. Choose that saved department or add a department with a different code.`)
      if (!canAction('/department-management', 'create')) throw new Error('You do not have permission to create this department.')
      let saveError
      try {
        await createDepartment({
          collegeId: Number(collegeId), departmentName: catalogDepartment.name,
          departmentCode: catalogDepartment.code, departmentType: COURSE_DEPARTMENT,
        })
      } catch (error) {
        saveError = error
      }
      assertScope()
      const refreshed = await loadDepartments().catch(error => { throw saveError ?? error })
      saved = findPreferenceDepartment(refreshed, catalogDepartment)
      if (!saved) throw saveError ?? new Error(`${catalogDepartment.name} is missing from the Departments list after saving. Retry Save & Continue to check the saved record.`)
    }
    if (!saved || !isCourseDepartment(saved)) throw new Error('The selected Course Department could not be verified. Check its code in Departments.')
    const id = String(entityId(saved, 'department') ?? '')
    if (!id) throw new Error('The department ID could not be verified. Retry to check the saved department.')
    setDepartments(rows => [...rows.filter(row => String(entityId(row, 'department')) !== id), saved])
    setDepartmentId(id)
    rememberCreated('departments', id)
    eventBus.emit(ERP_EVENTS.DEPARTMENT_SAVED, { collegeId, departmentId: id })
    return id
  }
  const saveProgram = async (selectedDepartmentId = departmentId) => {
    validateProgram()
    if (!selectedDepartmentId || (!catalogDepartment && !departments.some(row => String(entityId(row, 'department')) === selectedDepartmentId))) throw new Error('Select a Course Department before continuing.')
    const payload = { courseName: program.name.trim(), courseCode: program.code.trim().toUpperCase(), collegeId: Number(collegeId),
      departmentId: branches.some(row => String(row.departmentId) !== selectedDepartmentId) ? null : Number(selectedDepartmentId), durationYears: Number(program.durationYears), totalSemesters: Number(program.totalSemesters),
      courseType: program.type, status: program.status === 'Active' ? 1 : 0, eligibility: null, description: null }
    // Reconcile a lost response before retrying a create.
    const latest = records(await getCourses()).filter(row => belongsToCollege(row, collegeId))
    const matching = latest.find(row => codeOf(row, 'course') === payload.courseCode)
    if (existingChoice) {
      const saved = latest.find(row => String(entityId(row, 'course')) === String(courseId.current))
      if (!saved) throw new Error('The selected program is no longer available.')
      const savedDepartment = saved.departmentId ?? saved.DepartmentId
      if (savedDepartment && (String(savedDepartment) !== selectedDepartmentId || branches.some(row => String(row.departmentId) !== String(savedDepartment)))) {
        if (!canAction('/courses', 'edit')) throw new Error('Permission to update the program is required to assign branches across departments. Your entries are retained.')
        // A null course-level department is the existing API's shared-program
        // mapping. Department ownership stays on each branch; preserve the
        // saved program identity and metadata when enabling that mapping.
        await updateCourse(courseId.current, {
          collegeId: Number(collegeId), departmentId: null,
          courseName: nameOf(saved, 'course'), courseCode: codeOf(saved, 'course'),
          courseShortName: saved.courseShortName ?? saved.shortName ?? null,
          courseType: saved.courseType ?? saved.type ?? null,
          durationYears: Number(saved.durationYears ?? saved.durationValue ?? saved.duration),
          totalSemesters: Number(saved.totalSemesters ?? saved.semesters),
          eligibility: saved.eligibility ?? null, description: saved.description ?? null,
          status: saved.status,
        })
        assertScope()
        const verified = records(await getCourses()).find(row => String(entityId(row, 'course')) === String(courseId.current))
        if (!verified || (verified.departmentId ?? verified.DepartmentId)) throw new Error('The shared program mapping could not be verified. Your department and branch entries are retained; retry to check the saved program.')
      }
      return
    }
    if (!courseId.current && matching) {
      if (!attemptedCourse.current) throw new Error('This program code already exists. Open its saved configuration.')
      courseId.current = entityId(matching, 'course')
    }
    if (courseId.current) {
      if (savedProgramPayload.current !== JSON.stringify(payload)) {
        if (!canAction('/courses', 'edit')) throw new Error('You do not have permission to update this program.')
        await updateCourse(courseId.current, payload)
      }
    }
    else {
      if (!canAction('/courses', 'create')) throw new Error('You do not have permission to create this program.')
      attemptedCourse.current = true
      let saveError
      try {
        const response = await createCourse(payload)
        courseId.current = entityId(response?.data?.data ?? response?.data ?? response, 'course')
      } catch (error) {
        saveError = error
      }
      assertScope()
      if (!courseId.current) {
        const courses = await getCourses().then(records).catch(error => { throw saveError ?? error })
        assertScope()
        const saved = courses.find(row => belongsToCollege(row, collegeId) &&
          codeOf(row, 'course') === payload.courseCode && nameOf(row, 'course') === payload.courseName)
        courseId.current = entityId(saved, 'course')
      }
      if (!courseId.current) throw saveError ?? new Error('Program submitted, but its saved ID is unavailable. Retry to verify it without creating another program.')
    }
    savedProgramPayload.current = JSON.stringify(payload)
    assertScope()
  }
  const addBranch = () => {
    if (!branch.name.trim() || !branch.code.trim() || !branch.status) return setError('Enter a branch name, code and status.')
    const intake = Number(branch.intakeCapacity)
    if (!Number.isInteger(intake) || intake < 1 || intake > 2147483647) return setError('Enter a valid whole number of seats for Intake Capacity.')
    const code = branch.code.trim().toUpperCase()
    if (branches.some(row => row.code === code && row.key !== editingBranch)) return setError('That branch code is already in this program.')
    if (editingBranch) setBranches(rows => rows.map(row => row.key === editingBranch ? { ...row, ...branch, code, name: branch.name.trim(), departmentId: branch.departmentId || departmentId } : row))
    else setBranches(rows => [...rows, { ...branch, custom: !catalogDepartment || branch.custom, key: code, code, name: branch.name.trim(), departmentId: branch.departmentId || departmentId, terms: semesterStructure(program).map(term => ({ ...term, academicYearId: '', startDate: '', endDate: '', status: '0' })) }])
    setEditingBranch(null)
    setBranch({ ...emptyBranch, departmentId }); setError('')
  }
  const removeBranch = key => {
    setBranches(rows => rows.filter(row => row.key !== key))
    if (editingBranch === key) {
      setEditingBranch(null)
      setBranch({ ...emptyBranch, departmentId })
    }
  }
  const persistBranches = async () => {
    if (editingBranch || branch.name.trim() || branch.code.trim() || branch.intakeCapacity !== '' || branch.status) throw new Error('Add the entered branch to the list before continuing.')
    if (!branches.length) throw new Error('Add at least one branch.')
    for (const item of branches) {
      assertScope()
      const latest = records(await getBranches())
      const matching = latest.find(row => String(row.courseId) === String(courseId.current) && codeOf(row, 'branch') === item.code)
      let id = branchIds.current.get(item.key)
      if (!id && matching) {
        if (!attemptedBranches.current.has(item.key)) throw new Error(item.code + ': this branch already exists.')
        id = entityId(matching, 'branch'); branchIds.current.set(item.key, id)
      }
      const payload = { courseId: Number(courseId.current), departmentId: Number(item.departmentId), branchName: item.name, branchCode: item.code,
        intakeCapacity: Number(item.intakeCapacity), duration: Number(program.durationYears), totalSemesters: Number(program.totalSemesters), status: item.status === 'Active' ? 1 : 0, specialization: null }
      if (id) {
        if (savedBranchPayloads.current.get(item.key) !== JSON.stringify(payload)) {
          if (!canAction('/branches', 'edit')) throw new Error('You do not have permission to update branches.')
          await updateBranch(id, payload)
        }
      } else {
        if (!canAction('/branches', 'create')) throw new Error('You do not have permission to create branches.')
        attemptedBranches.current.add(item.key)
        const response = await createBranch(payload)
        id = entityId(response?.data?.data ?? response?.data ?? response, 'branch')
        if (!id) id = entityId(records(await getBranches()).find(row => String(row.courseId) === String(courseId.current) && codeOf(row, 'branch') === item.code), 'branch')
        if (!id) throw new Error(item.code + ': saved branch ID could not be verified. Retry to check it.')
        branchIds.current.set(item.key, id)
      }
      savedBranchPayloads.current.set(item.key, JSON.stringify(payload))
      setBranches(rows => rows.map(row => row.key === item.key ? { ...row, id } : row))
    }
    assertScope()
  }
  const scheduleError = async () => {
    const rows = records(await getSemesters())
    const validation = validateSemesterSchedules(mappedBranches, years, rows)
    if (validation) throw new Error(validation)
  }
  const next = () => run(async () => {
    if (step === 0) validateProgram()
    if (step === 1) {
      validateProgram()
      if (catalogProgram && !existingChoice && !courseId.current && !canAction('/courses', 'create')) throw new Error('You do not have permission to create this program.')
      await saveProgram(catalogDepartment ? await saveCatalogDepartment() : departmentId)
    }
    if (step === 2) { await saveProgram(); await persistBranches() }
    if (step === 3) await scheduleError()
    if (step === 4) {
      await scheduleError()
      await saveSemesterSchedules({ courseId: courseId.current, branches: mappedBranches, list: getSemesters, assertScope,
        create: payload => { if (!canAction('/semester-management', 'create')) throw new Error('Semester creation is not permitted.'); return createSemester(payload) },
        update: (id, payload) => { if (!canAction('/semester-management', 'edit')) throw new Error('Semester updates are not permitted.'); return updateSemester(id, payload) },
        confirmOverwrite: () => window.confirm('Replace the dates of this saved semester schedule?') })
      assertScope(); await onComplete(); return
    }
    go(step + 1)
  })
  const field = (label, value, change, options = {}) => <label>{label}<input {...options} value={value} onChange={event => change(event.target.value)} /></label>
  const select = (label, value, change, children) => <label>{label}<select value={value} onChange={event => change(event.target.value)}><option value="">Select {label.toLowerCase()}</option>{children}</select></label>
  const departmentOptions = departments.map(row => <option key={entityId(row, 'department')} value={entityId(row, 'department')}>{nameOf(row, 'department')}</option>)
  const chooseDepartment = choice => {
    if (choice === newChoice) {
      setAddingDepartment(true)
      return
    }
    if (choice === (departmentCode || departmentId)) return
    const preference = catalogProgram?.departments.find(row => row.code === choice)
    setDepartmentCode(preference?.code ?? '')
    setDepartmentId(preference ? '' : choice)
    setBranch(emptyBranch)
    setEditingBranch(null)
    setError('')
  }
  const updateTerm = (key, number, changes) => setBranches(rows => rows.map(row => row.key === key ? { ...row, terms: row.terms.map(term => term.semesterNumber === number ? { ...term, ...changes } : term) } : row))
  return <>
    <ViewDialog title="Add Program" subtitle="Configure the program, departments, branches and semester dates." className="program-creation-dialog" maxWidth="940px" showExport={false} busy={busy} bodyRef={body}
      onClose={() => { if (!busy && (!courseId.current || window.confirm('Leave this setup? Saved program and branch records will remain available in Programs.'))) onClose() }}
      footerContent={<><span>{busy && step === 4 ? 'Saving semester schedules…' : `Step ${step + 1} of 5`}</span><div className="shared-view-dialog__footer-actions"><button type="button" className="erp-btn erp-btn--secondary" disabled={busy || step === 0} onClick={() => go(step - 1)}>Back</button><button type="button" className="erp-btn erp-btn--primary" disabled={busy || !catalog} onClick={next}>{busy ? 'Saving…' : step === 4 ? 'Submit Program' : 'Save & Continue'}</button></div></>}>
      <ol className="program-creation-steps" aria-label="Program setup steps">{steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
      {error && <p role="alert" className="program-creation-error">{error}</p>}
      {!catalog && <p role="status">Loading program preferences…</p>}
      {catalog?.bundled && step === 0 && <p role="status">Server preferences are unavailable. Using the catalog included with this build.</p>}
      <fieldset disabled={busy || !catalog} className="program-creation-fields">
      <legend>{steps[step]}</legend>
      {step === 0 && <div className="program-creation-grid">
        <label>Program Name
          <select value={programChoice} disabled={branches.length > 0 || Boolean(courseId.current) && !existingChoice} onChange={event => chooseProgram(event.target.value)}>
            <option value="">Select program</option>
            {programPreferences.map(group => <optgroup key={group.label} label={group.label}>
              {group.programs.map(preference => {
                const savedCourses = preferencesWithSavedCourses.get(preference.code)
                const presetValue = `preference:${preference.code}`
                return savedCourses.length && programChoice !== presetValue
                  ? savedCourses.map(row => <option key={entityId(row, 'course')} value={entityId(row, 'course')}>{nameOf(row, 'course')} ({codeOf(row, 'course')})</option>)
                  : <option key={preference.code} value={presetValue}>{preference.label} ({preference.name})</option>
              })}
            </optgroup>)}
            {otherSavedCourses.length > 0 && <optgroup label="Other Saved Programs">
              {otherSavedCourses.map(row => <option key={entityId(row, 'course')} value={entityId(row, 'course')}>{nameOf(row, 'course')} ({codeOf(row, 'course')})</option>)}
            </optgroup>}
            <option value="new">+ Create New Program</option>
          </select>
        </label>
        {programChoice && !existingChoice && field('New Program Name', program.name, name => setProgram({ ...program, name }))}
        {field('Program Code', program.code, code => setProgram({ ...program, code }), { disabled: Boolean(existingChoice) })}
        {field('Duration in Years', program.durationYears, durationYears => setProgram({ ...program, durationYears }), { type: 'number', min: 1, disabled: Boolean(existingChoice) || branches.length > 0 })}
        {field('Total Semesters', program.totalSemesters, totalSemesters => setProgram({ ...program, totalSemesters }), { type: 'number', min: 1, max: 100, disabled: Boolean(existingChoice) || branches.length > 0 })}
        {existingChoice ? <>{field('Academic Level', program.type, () => {}, { readOnly: true })}{field('Status', program.status, () => {}, { readOnly: true })}</> : <>
          {select('Academic Level', program.type, type => setProgram({ ...program, type }), <><option value="Undergraduate">Undergraduate (UG)</option><option value="Postgraduate">Postgraduate (PG)</option><option value="Diploma">Diploma</option><option value="Doctorate">Doctorate</option></>)}
          {select('Status', program.status, status => setProgram({ ...program, status }), <><option>Active</option><option>Inactive</option></>)}
        </>}
      </div>}
      {step === 1 && <><div className="program-creation-grid">
        {select('Department', departmentCode || departmentId, chooseDepartment, <>
          {catalogProgram ? <>
            <optgroup label="Preferred Departments">
              {catalogProgram.departments.map(row => <option key={row.code} value={row.code}>{row.name}</option>)}
            </optgroup>
            {otherDepartments.length > 0 && <optgroup label="Other Saved Departments">
              {otherDepartments.map(row => <option key={entityId(row, 'department')} value={entityId(row, 'department')}>{nameOf(row, 'department')}</option>)}
            </optgroup>}
          </> : departmentOptions}
          {canAction('/department-management', 'create') && <option value={newChoice}>+ Add New Department</option>}
        </>)}
      </div>
        {departmentId && <p>Head / In-Charge: {departments.find(row => String(entityId(row, 'department')) === String(departmentId))?.hodName || departments.find(row => String(entityId(row, 'department')) === String(departmentId))?.hod || 'Not assigned'}</p>}</>}
      {step === 2 && <><div className="program-creation-grid">
        {catalogDepartment ? <>
          {editingBranch
            ? field('Branch Name', branch.name, name => setBranch({ ...branch, name }), { readOnly: !branch.custom })
            : select('Branch Name', branch.custom ? newChoice : branch.code, code => {
              const preferredBranch = catalogDepartment.branches.find(row => row.code === code)
              setBranch({ ...branch, name: preferredBranch?.name ?? '', code: preferredBranch?.code ?? '', departmentId, custom: code === newChoice })
            }, <>
              {catalogDepartment.branches.map(row => <option key={row.code} value={row.code}>{row.name}</option>)}
              <option value={newChoice}>+ Add New Branch</option>
            </>)}
          {branch.custom && !editingBranch && field('New Branch Name', branch.name, name => setBranch({ ...branch, name }))}
          {field('Branch Code', branch.code, code => setBranch({ ...branch, code }), { readOnly: !branch.custom })}
          {field('Branch Department', nameOf(departments.find(row => String(entityId(row, 'department')) === (branch.departmentId || departmentId)) ?? {}, 'department'), () => {}, { readOnly: true })}
        </> : <>
          {field('Branch Name', branch.name, name => setBranch({ ...branch, name }))}
          {field('Branch Code', branch.code, code => setBranch({ ...branch, code }))}
          {select('Branch Department', branch.departmentId || departmentId, value => setBranch({ ...branch, departmentId: value }), departmentOptions)}
        </>}
        {select('Branch Status', branch.status, status => setBranch({ ...branch, status }), <><option>Active</option><option>Inactive</option></>)}
        {field('Intake Capacity', branch.intakeCapacity, intakeCapacity => setBranch({ ...branch, intakeCapacity }), { type: 'number', min: 1, max: 2147483647, step: 1, required: true })}
        {field('Branch Duration (Years)', program.durationYears, () => {}, { readOnly: true })}
        {field('Branch Semester Count', program.totalSemesters, () => {}, { readOnly: true })}
      </div><p>{program.durationYears} years · {program.totalSemesters} semesters per branch</p><button type="button" className="erp-btn erp-btn--secondary" onClick={addBranch}>{editingBranch ? 'Save Branch' : 'Add Branch'}</button>
      <ul className="program-creation-branches">{branches.map(row => <li key={row.key}><strong>{row.name} ({row.code})</strong><span>{nameOf(departments.find(dept => String(entityId(dept, 'department')) === String(row.departmentId)) || {}, 'department')} · {row.status} · Intake Capacity: {row.intakeCapacity}{row.id ? ' · Saved' : ''}</span><button type="button" className="erp-btn erp-btn--secondary" onClick={() => { setEditingBranch(row.key); setBranch({ name: row.name, code: row.code, departmentId: row.departmentId, status: row.status, intakeCapacity: row.intakeCapacity, custom: row.custom }) }}>Edit</button>{!row.id && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => removeBranch(row.key)}>Remove</button>}</li>)}</ul></>}
      {(step === 3 || step === 4) && <>
        {step === 4 && <p><strong>{program.name} ({program.code})</strong> · {program.type} · {program.durationYears} years · {program.status}. Department: {nameOf(departments.find(row => String(entityId(row, 'department')) === String(departmentId)) || {}, 'department')}</p>}
        {step === 3 && <p className="program-creation-note">Enter dates from your academic calendar. Leave both dates blank to schedule later. Automatic date generation requires calendar scheduling rules that the current API does not supply.</p>}
        {mappedBranches.map(row => <section className="program-creation-schedule" key={row.key}><h3>{row.name} · {row.code}</h3>
          <p>Intake Capacity: {row.intakeCapacity}</p>
          {step === 4 && <p>{nameOf(departments.find(dept => String(entityId(dept, 'department')) === String(row.departmentId)) || {}, 'department')} · {row.status} · {row.terms.length} semesters · Head: {(() => { const dept = departments.find(dept => String(entityId(dept, 'department')) === String(row.departmentId)); return dept?.hodName || dept?.hod || (dept?.hodUserId ? 'User #' + dept.hodUserId : 'Not assigned') })()}</p>}
          {row.terms.map(term => <div key={term.semesterNumber} className="program-creation-term">
            {step === 3 ? <>
              {field('Semester ' + term.semesterNumber, term.semesterName, semesterName => updateTerm(row.key, term.semesterNumber, { semesterName }))}
              {field('Start Date', term.startDate, startDate => updateTerm(row.key, term.semesterNumber, { startDate }), { type: 'date' })}
              {field('End Date', term.endDate, endDate => updateTerm(row.key, term.semesterNumber, { endDate }), { type: 'date' })}
              {field('Status', term.startDate && term.endDate && term.startDate < term.endDate ? deriveLifecycleStatus(term) : 'Schedule Not Configured', () => {}, { readOnly: true })}
            </> : <><strong>{term.semesterName}</strong><span>{term.startDate || '—'} → {term.endDate || '—'}</span><span>{term.startDate && term.endDate && term.startDate < term.endDate ? deriveLifecycleStatus(term) : 'Schedule Not Configured'}</span></>}
          </div>)}
        </section>)}
      </>}
      </fieldset>
    </ViewDialog>
    {addingDepartment && <DepartmentManagement inlineCreate courseOnly onDismiss={() => setAddingDepartment(false)} onCreated={id => {
      // Close only the child dialog. Parent program/branch state stays mounted.
      if (id) {
        chooseDepartment(String(id))
        eventBus.emit(ERP_EVENTS.DEPARTMENT_SAVED, { collegeId, departmentId: String(id) })
      }
      setAddingDepartment(false)
      run(async () => { const rows = records(await getDepartments()).filter(row => belongsToCollege(row, collegeId) && isCourseDepartment(row)); assertScope(); setDepartments(rows); if (!id) throw new Error('Department saved. Select it from the refreshed list.') })
    }} />}
  </>
}
