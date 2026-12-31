import { requestEffectiveAccess } from '../auth/accessRequests.js'
import { canSelectCollege } from '../auth/collegeAuthorization.js'
import { getCollegeById, unwrapCollegeRecord } from '../auth/collegeApi.js'
import { campusApi } from '../api/apiEndpoints.js'
import { getCampusSelection, saveCampusSelection, getCampusModeActive, saveCampusMode, CAMPUS_SELECTION_EVENT } from '../utils/campusSelection.js'
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import academicService, { filterActiveOnly } from '../services/academicService'
import eventBus, { ERP_EVENTS } from '../services/eventBus'
import { getActiveAcademicYears } from '../utils/academicYearUtils'
import { createCollegeScope, selectedCollegeId as storedCollegeId } from '../utils/collegeScope'
import { getAccessToken, getSessionRevision, getUserCollegeId, getUserRole } from '../auth/auth'

const CONTEXT_STORAGE_KEY = 'pirnav_academic_context'
const NO_CAMPUSES = []

const normalizeCollegeDisplayName = (row) => {
  if (!row || typeof row !== 'object') return row
  const rawName = String(row.collegeName ?? row.name ?? row.CollegeName ?? '').trim()
  if (!/raghavendra/i.test(rawName)) return row
  return {
    ...row,
    name: 'Raghavendra Engineering College',
    collegeName: 'Raghavendra Engineering College',
  }
}

const AcademicContext = createContext(null)

const readStoredContext = () => {
  try {
    const assignedCollege = getUserRole() === 'admin' ? '' : getUserCollegeId()
    const raw = localStorage.getItem(CONTEXT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        return {
          collegeId: assignedCollege || (parsed.collegeId ? String(parsed.collegeId) : ''),
          academicYearId: assignedCollege && String(parsed.collegeId) !== assignedCollege ? '' : (parsed.academicYearId ? String(parsed.academicYearId) : ''),
        }
      }
    }
    // Fallback to legacy single-key storage if available
    const legacyYear = localStorage.getItem('pirnav-selected-academic-year-id')
    const legacyCollege = localStorage.getItem('selected_college_id') || localStorage.getItem('pirnav-selected-college-id')
    return {
      collegeId: assignedCollege || (legacyCollege ? String(legacyCollege) : ''),
      academicYearId: legacyYear ? String(legacyYear) : '',
    }
  } catch {
    return { collegeId: '', academicYearId: '' }
  }
}

const saveStoredContext = (collegeId, academicYearId) => {
  try {
    const payload = {
      collegeId: collegeId ? String(collegeId) : '',
      academicYearId: academicYearId ? String(academicYearId) : '',
    }
    localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(payload))
    if (collegeId) localStorage.setItem('pirnav-selected-college-id', String(collegeId))
    else {
      localStorage.removeItem('pirnav-selected-college-id')
      localStorage.removeItem('selected_college_id')
    }
    if (academicYearId) localStorage.setItem('pirnav-selected-academic-year-id', String(academicYearId))
    else localStorage.removeItem('pirnav-selected-academic-year-id')
  } catch {}
}

export const AcademicProvider = ({ children }) => {
  const [colleges, setColleges] = useState([])
  const [campusRevision, setCampusRevision] = useState(0)
  const refreshCampuses = useCallback(() => setCampusRevision(current => current + 1), [])
  const [campusDirectory, setCampusDirectory] = useState(null)
  const [campusModeActive, setCampusModeActive] = useState(() => getCampusModeActive(readStoredContext().collegeId))
  const [academicYears, setAcademicYears] = useState([])
  const [departments, setDepartments] = useState([])
  const [courses, setCourses] = useState([])
  const [branches, setBranches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [sections, setSections] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const hierarchyRequest = useRef(0)
  const contextChangeRequest = useRef(0)
  const [collegeAuthorization, setCollegeAuthorization] = useState(null)
  const [collegeAccessSnapshot, setCollegeAccessSnapshot] = useState(null)

  // Stored working context IDs
  const [selectedCollegeId, setSelectedCollegeId] = useState(() => readStoredContext().collegeId)
  const [selectedCampusId, setSelectedCampusId] = useState(() => getCampusSelection(readStoredContext().collegeId))
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState(() => readStoredContext().academicYearId)

  const loadHierarchy = useCallback(async () => {
    let requestedCollegeId = storedCollegeId()
    let loadingResource = 'account access (GET /api/auth/me/access)'
    const requestId = ++hierarchyRequest.current
    const revision = getSessionRevision()
    try {
      setLoading(true)
      setError(null)
      setCollegeAccessSnapshot(null)
      setAcademicYears([]); setDepartments([]); setCourses([]); setBranches([]); setSemesters([]); setSections([])
      if (!getAccessToken()) {
        setCollegeAuthorization(null)
        return
      }
      const authorization = await requestEffectiveAccess()
      if (requestId !== hierarchyRequest.current || getSessionRevision() !== revision) return
      setCollegeAuthorization(authorization)
      // Resolve the college before requesting any college-scoped resources.
      const assignedCollege = authorization.isSuperAdmin === true ? '' : String(authorization.primaryCollegeId ?? authorization.collegeId ?? '')
      let cols
      if (authorization.isSuperAdmin === true) {
        loadingResource = 'college directory (GET /api/v1/colleges)'
        cols = await academicService.getColleges(false)
      } else {
        if (!/^[1-9]\d*$/.test(assignedCollege)) throw new Error('Your account has no assigned college. Contact your administrator.')
        const canViewCollegeMetadata = authorization.isCollegeAdmin === true || authorization.permissions?.colleges?.view !== false
        const fallbackCollege = () => ([{
          id: assignedCollege,
          collegeId: assignedCollege,
          name: authorization.collegeName ?? '',
          collegeName: authorization.collegeName ?? '',
          status: 'Active',
        }])
        if (!canViewCollegeMetadata) {
          cols = fallbackCollege()
        } else {
          loadingResource = `assigned college profile (GET /api/v1/colleges/${assignedCollege})`
          try {
            const response = await getCollegeById(assignedCollege)
            const row = unwrapCollegeRecord(response?.data ?? response)
            const id = String(row?.collegeId ?? row?.id ?? row?.CollegeId ?? '')
            if (id !== assignedCollege) throw new Error('The returned college does not match your assigned college.')
            cols = [{ ...row, id, collegeId: id, name: row.collegeName ?? row.name ?? row.CollegeName ?? '', status: row.status ?? row.collegeStatus ?? row.isActive }]
          } catch (collegeErr) {
            const collegeStatus = Number(collegeErr?.status ?? collegeErr?.response?.status)
            if (collegeStatus === 403 && authorization.isCollegeAdmin !== true) {
              cols = fallbackCollege()
            } else {
              throw collegeErr
            }
          }
        }
      }
      if (requestId !== hierarchyRequest.current || storedCollegeId() !== requestedCollegeId || getSessionRevision() !== revision) return
      if (cols?.loadError) throw new Error('College details could not be loaded. Please retry.')
      const safeColleges = (cols || [])
        .filter(row => canSelectCollege(authorization, row.id ?? row.collegeId, getUserCollegeId()) && (!assignedCollege || String(row.id ?? row.collegeId) === assignedCollege))
        .map(normalizeCollegeDisplayName)
      setColleges(safeColleges)
      const available = filterActiveOnly(safeColleges)
      if (!available.length) {
        setSelectedCollegeId('')
        setSelectedAcademicYearId('')
        setError(!(cols || []).length
          ? 'The server returned no colleges for your account. Ask your administrator to check the college records.'
          : !safeColleges.length
            ? 'Your account is not assigned to any of the returned colleges. Ask your administrator to check your college access.'
            : 'No active colleges are available for your account.')
        return
      }
      const college = available.find(row => String(row.id ?? row.collegeId) === requestedCollegeId)
        || available.find(row => String(row.id ?? row.collegeId) === String(getUserCollegeId()))
        || available[0]
      const initialCollegeId = college ? String(college.id ?? college.collegeId) : ''
      if (initialCollegeId !== requestedCollegeId) {
        saveStoredContext(initialCollegeId, '')
        requestedCollegeId = initialCollegeId
        setAcademicYears([])
        setSelectedAcademicYearId('')
      }
      setSelectedCollegeId(initialCollegeId)
      loadingResource = 'college account access (GET /api/auth/me/access)'
      const scopedAccess = initialCollegeId && String(authorization.collegeId ?? '') !== initialCollegeId ? await requestEffectiveAccess(initialCollegeId) : authorization
      if (requestId !== hierarchyRequest.current || storedCollegeId() !== requestedCollegeId || getSessionRevision() !== revision) return
      setCollegeAccessSnapshot({ revision, collegeId: initialCollegeId, value: scopedAccess })
      const hasModuleView = moduleKey => authorization.isSuperAdmin === true || authorization.permissions?.[moduleKey]?.view !== false
      const results = await Promise.allSettled([
        hasModuleView('academic_years') ? academicService.getAcademicYears(false) : Promise.resolve([]),
        hasModuleView('departments') ? academicService.getDepartments(false) : Promise.resolve([]),
        hasModuleView('courses') ? academicService.getCourses({}, false) : Promise.resolve([]),
        hasModuleView('branches') ? academicService.getBranches(null, false) : Promise.resolve([]),
        hasModuleView('semesters') ? academicService.getSemesters(null, false) : Promise.resolve([]),
        hasModuleView('sections') ? academicService.getSections({}, false) : Promise.resolve([]),
      ])
      const [years, depts, crss, brns, sems, secs] = results.map(result =>
        result.status === 'fulfilled' ? result.value : Object.assign([], { loadError: true }))
      if (requestId !== hierarchyRequest.current || getSessionRevision() !== revision) return

      if (storedCollegeId() !== requestedCollegeId) return

      const failed = ['Academic years', 'Departments', 'Courses', 'Branches', 'Semesters', 'Sections']
        .filter((_, index) => results[index].status === 'rejected' || results[index].value?.loadError)
      if (failed.length) setError(`${failed.join(', ')} could not be loaded. Please retry.`)

      setColleges(safeColleges)
      setDepartments(depts || [])
      setCourses(crss || [])
      setBranches(brns || [])
      setSemesters(sems || [])
      setSections(secs || [])

      // Validate or resolve default College
      const stored = readStoredContext()
      const availableColleges = filterActiveOnly(safeColleges)
      let resolvedColId = ''
      if (stored.collegeId && availableColleges.some(c => String(c.id ?? c.collegeId) === String(stored.collegeId))) {
        resolvedColId = String(stored.collegeId)
      } else {
        const preferredCollege = availableColleges.find(c => String(c.id ?? c.collegeId) === String(getUserCollegeId()))
        const defaultCol = preferredCollege || availableColleges[0]
        resolvedColId = defaultCol ? String(defaultCol.id ?? defaultCol.collegeId) : ''
      }
      setSelectedCollegeId(resolvedColId)
      // The academic-years endpoint may omit CollegeId from its DTO. Filtering
      // by inferred ownership drops every year in that response, leaving the
      // header selector at “Not Configured”. The API is already scoped by the
      // selected college context, so preserve its rows here.
      const yearRows = Array.isArray(years) ? years : []
      const hasOwnership = yearRows.some(row => row.collegeId != null || row.CollegeId != null || row.college_id != null)
      const safeYears = hasOwnership ? createCollegeScope(resolvedColId)(yearRows) : yearRows
      setAcademicYears(safeYears)

      // Validate or resolve default Academic Year
      let resolvedYearId = ''
      if (stored.academicYearId && safeYears.some(y => String(y.id ?? y.academicYearId) === String(stored.academicYearId))) {
        resolvedYearId = String(stored.academicYearId)
      } else {
        const defaultYear = safeYears.find(y => y.isCurrent || String(y.status).toLowerCase() === 'active' || y.isActive) || safeYears[0]
        resolvedYearId = defaultYear ? String(defaultYear.id ?? defaultYear.academicYearId) : ''
      }
      setSelectedAcademicYearId(resolvedYearId)

      // Persist validated context
      saveStoredContext(resolvedColId, resolvedYearId)
    } catch (err) {
      if (getSessionRevision() !== revision) return
      if (storedCollegeId() !== requestedCollegeId) return
      if (requestId !== hierarchyRequest.current) return
      const status = Number(err.status ?? err.response?.status)
      const denialReason = [
        'No active role is assigned.',
        'An active college assignment is required.',
      ].find(message => err.message === message)
      const reference = /^[a-z0-9:_-]{1,100}$/i.test(err.correlationId || '') ? ` Reference: ${err.correlationId}.` : ''
      setError(status === 503 ? `The backend service is temporarily unavailable (503) while loading ${loadingResource}. Please retry.${reference}`
        : status === 401 ? 'Your session has expired. Sign in again.'
        : status === 403 ? `Access denied (403) while loading ${loadingResource}. ${denialReason || 'Ask your administrator to check this request.'}${reference}`
        : status >= 500 ? `Could not load ${loadingResource} (HTTP ${status}). Please retry.${reference}`
        : err.message || 'Academic configuration could not be loaded. Please retry.')
      console.warn('Error loading academic hierarchy context:', err)
    } finally {
      if (requestId === hierarchyRequest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHierarchy()
    const unsubscribe = eventBus.subscribe(ERP_EVENTS.ACADEMIC_UPDATED, () => {
      academicService.clearCache()
      loadHierarchy()
    })
    const syncStorage = event => {
      if (event.key && !['pirnav_academic_context', 'pirnav-selected-college-id', 'selected_college_id', 'pirnav-selected-academic-year-id'].includes(event.key)) return
      const stored = readStoredContext()
      setSelectedCollegeId(stored.collegeId); setSelectedAcademicYearId(stored.academicYearId)
      academicService.clearCache()
      loadHierarchy()
    }
    window.addEventListener('storage', syncStorage)
    return () => { hierarchyRequest.current++; contextChangeRequest.current++; unsubscribe(); window.removeEventListener('storage', syncStorage) }
  }, [loadHierarchy])

  const canListCampuses = collegeAuthorization?.isSuperAdmin === true || collegeAuthorization?.isCollegeAdmin === true
  useEffect(() => {
    if (!selectedCollegeId || !getAccessToken()) {
      setCampusDirectory(null)
      setSelectedCampusId('')
      return undefined
    }
    let active = true
    campusApi.status(selectedCollegeId).then(statusResponse => {
      const activeMode = statusResponse?.data?.campusModeActive === true || statusResponse?.campusModeActive === true
      if (!active) return
      setCampusModeActive(activeMode)
      saveCampusMode(selectedCollegeId, activeMode)
      if (!activeMode) {
        setCampusDirectory({ collegeId: selectedCollegeId, items: [] })
        setSelectedCampusId('')
        return null
      }
      return canListCampuses
        ? campusApi.list({
          collegeId: selectedCollegeId,
          isSuperAdmin: collegeAuthorization?.isSuperAdmin === true,
          pageSize: 100,
          isActive: true,
        })
        : campusApi.workspaceOptions(selectedCollegeId)
    })
      .then(result => {
        if (!result) return
        if (!active) return
        const rows = Array.isArray(result?.items) ? result.items : []
        const activeRows = rows.filter(item => {
          const st = item?.status ?? item?.isActive
          if (st === undefined || st === null) return true
          return st === 1 || st === '1' || st === true || String(st).toLowerCase() === 'active'
        })
        setCampusDirectory({ collegeId: selectedCollegeId, items: activeRows })
        const stored = getCampusSelection(selectedCollegeId)
        const matches = activeRows.some(c => String(c?.id ?? c?.campusId) === String(stored))
        const nextId = matches ? stored : String(activeRows[0]?.id ?? activeRows[0]?.campusId ?? '')
        setSelectedCampusId(nextId)
        if (nextId !== stored) saveCampusSelection(selectedCollegeId, nextId)
      })
      .catch(() => {
        if (active) {
          setCampusDirectory(null)
          setCampusModeActive(false)
          setSelectedCampusId('')
        }
      })
    return () => { active = false }
  }, [selectedCollegeId, canListCampuses, collegeAuthorization?.isSuperAdmin, campusRevision])

  useEffect(() => {
    const refreshMode = event => {
      if (event?.detail?.collegeId && String(event.detail.collegeId) !== String(selectedCollegeId)) return
      if (selectedCollegeId) setCampusModeActive(getCampusModeActive(selectedCollegeId))
      setCampusRevision(value => value + 1)
    }
    window.addEventListener(CAMPUS_SELECTION_EVENT, refreshMode)
    return () => window.removeEventListener(CAMPUS_SELECTION_EVENT, refreshMode)
  }, [selectedCollegeId])

  const scopeRecords = useMemo(() => {
    const hierarchy = { departments, courses, branches, semesters, sections }
    const filter = createCollegeScope(selectedCollegeId, hierarchy)
    return (rows, related) => related
      ? createCollegeScope(selectedCollegeId, { ...hierarchy, ...related })(rows)
      : filter(rows)
  }, [selectedCollegeId, departments, courses, branches, semesters, sections])

  // Active items helpers
  const activeColleges = filterActiveOnly(colleges)
  const campuses = campusDirectory && campusDirectory.collegeId === selectedCollegeId ? campusDirectory.items : NO_CAMPUSES
  const activeCampuses = campuses
  const activeAcademicYears = getActiveAcademicYears(academicYears)
  const activeDepartments = filterActiveOnly(scopeRecords(departments))
  const activeCourses = filterActiveOnly(scopeRecords(courses))
  const activeBranches = filterActiveOnly(scopeRecords(branches))
  const activeSemesters = filterActiveOnly(scopeRecords(semesters))
  const activeSections = filterActiveOnly(scopeRecords(sections))

  const currentAcademicYear = useMemo(() => {
    return academicYears.find(y => y.isCurrent) || activeAcademicYears[0] || academicYears[0] || null
  }, [academicYears, activeAcademicYears])

  const selectedCollege = useMemo(() => {
    const availableColleges = filterActiveOnly(colleges)
    return availableColleges.find(c => String(c.id ?? c.collegeId) === String(selectedCollegeId)) || null
  }, [colleges, selectedCollegeId])

  const selectedCampus = useMemo(() => {
    return activeCampuses.find(c => String(c.id ?? c.campusId) === String(selectedCampusId)) || null
  }, [activeCampuses, selectedCampusId])

  const selectCampus = useCallback((campusOrId) => {
    const nextId = typeof campusOrId === 'object'
      ? String(campusOrId?.id ?? campusOrId?.campusId ?? '')
      : String(campusOrId ?? '')
    const changed = nextId !== String(selectedCampusId ?? '')
    setSelectedCampusId(nextId)
    if (selectedCollegeId && nextId) saveCampusSelection(selectedCollegeId, nextId)
    if (changed) {
      academicService.clearCache()
      loadHierarchy()
    }
  }, [selectedCollegeId, selectedCampusId, loadHierarchy])

  const selectedAcademicYear = useMemo(() => {
    return academicYears.find(y => String(y.id ?? y.academicYearId) === String(selectedAcademicYearId)) || null
  }, [academicYears, selectedAcademicYearId])

  const isHistoricalYear = Boolean(
    currentAcademicYear &&
    selectedAcademicYear &&
    String(selectedAcademicYear.id ?? selectedAcademicYear.academicYearId) !== String(currentAcademicYear.id ?? currentAcademicYear.academicYearId) &&
    (selectedAcademicYear.name || '').replace(/\s+/g, '') !== (currentAcademicYear.name || '').replace(/\s+/g, '')
  )

  const isContextReady = Boolean(selectedCollege && selectedAcademicYear)

  // Atomically apply a new Global Academic Context
  const applyAcademicContext = useCallback(async (newCollegeId, newAcademicYearId) => {
    const assignedCollege = collegeAuthorization?.isSuperAdmin === true ? '' : String(collegeAuthorization?.primaryCollegeId ?? collegeAuthorization?.collegeId ?? '')
    if (assignedCollege && String(newCollegeId) !== assignedCollege) throw new Error('Select the college assigned to your account.')
    const colId = String(newCollegeId ?? '')
    if (!collegeAuthorization || !canSelectCollege(collegeAuthorization, colId, getUserCollegeId()) || !filterActiveOnly(colleges).some(row => String(row.id ?? row.collegeId) === colId)) throw new Error('An active authorized college assignment is required.')
    const changeId = ++contextChangeRequest.current
    const revision = getSessionRevision()
    const verifiedAccess = await requestEffectiveAccess(colId)
    if (changeId !== contextChangeRequest.current || revision !== getSessionRevision()) return { success: false, cancelled: true }
    const collegeChanged = colId !== String(readStoredContext().collegeId || '')
    const yrId = collegeChanged ? '' : String(newAcademicYearId ?? '')
    if (yrId && !academicYears.some(row => String(row.id ?? row.academicYearId) === yrId)) throw new Error('Select an academic year belonging to the current college.')

    hierarchyRequest.current++
    setLoading(true)
    setCollegeAccessSnapshot({ revision, collegeId: colId, value: verifiedAccess })
    setSelectedCollegeId(colId)
    if (collegeChanged) { setAcademicYears([]); setDepartments([]); setCourses([]); setBranches([]); setSemesters([]); setSections([]) }
    setSelectedAcademicYearId(yrId)
    saveStoredContext(colId, yrId)

    const targetCol = colleges.find(c => String(c.id ?? c.collegeId) === colId) || null
    const targetYr = academicYears.find(y => String(y.id ?? y.academicYearId) === yrId) || null

    // Clear stale memory caches if needed
    academicService.clearCache?.()

    // Broadcast change
    eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED, {
      collegeId: colId,
      college: targetCol,
      academicYearId: yrId,
      academicYear: targetYr,
    })
    eventBus.emit(ERP_EVENTS.ACADEMIC_YEAR_CHANGED, {
      academicYearId: yrId,
      academicYear: targetYr,
    })

    return {
      success: true,
      college: targetCol,
      academicYear: targetYr,
    }
  }, [colleges, academicYears, collegeAuthorization])

  // Context-scoped Cascading helpers
  const getCoursesForDepartment = useCallback((departmentId, activeOnly = true) => {
    const list = activeOnly ? activeCourses : scopeRecords(courses)
    if (!departmentId) return list
    return list.filter(c => String(c.departmentId) === String(departmentId))
  }, [scopeRecords, courses, activeCourses])

  const getBranchesForCourse = useCallback((courseId, activeOnly = true) => {
    const list = activeOnly ? activeBranches : scopeRecords(branches)
    if (!courseId) return list
    return list.filter(b => String(b.courseId) === String(courseId))
  }, [scopeRecords, branches, activeBranches])

  const getSemestersForCourse = useCallback((courseId, activeOnly = true, scope = {}) => {
    const list = activeOnly ? activeSemesters : scopeRecords(semesters)
    return list.filter(s => (s.semesterId ?? s.id) && (!courseId || String(s.courseId) === String(courseId)) &&
      (!scope.branchId || String(s.branchId) === String(scope.branchId)) &&
      (!scope.academicYearId || String(s.academicYearId) === String(scope.academicYearId)))
      .map(s => ({ ...s, id: s.semesterId ?? s.id, semesterName: s.semesterName || s.name || `Semester ${s.semesterNumber}` }))
      .sort((a, b) => Number(a.semesterNumber) - Number(b.semesterNumber))
  }, [scopeRecords, semesters, activeSemesters])

  const getSectionsForScope = useCallback((scope = {}, activeOnly = true) => {
    const list = activeOnly ? activeSections : scopeRecords(sections)
    return list.filter(sec => {
      const secYearId = String(sec.academicYearId ?? sec.academicYear ?? '')
      const targetYearId = String(scope.academicYearId || selectedAcademicYearId || '')
      if (targetYearId && secYearId && secYearId !== targetYearId) return false
      if (scope.departmentId && String(sec.departmentId) !== String(scope.departmentId)) return false
      if (scope.courseId && String(sec.courseId) !== String(scope.courseId)) return false
      if (scope.branchId && String(sec.branchId) !== String(scope.branchId)) return false
      if (scope.semesterId && String(sec.semesterId) !== String(scope.semesterId)) return false
      return true
    })
  }, [scopeRecords, sections, activeSections, selectedAcademicYearId])

  const resolveNames = useCallback((ids) => {
    return academicService.resolveHierarchyNames(ids)
  }, [])

  const value = {
    scopeRecords,
    isSuperAdmin: collegeAuthorization?.isSuperAdmin === true,
    assignedCollegeId: collegeAuthorization?.isSuperAdmin === true ? null : String(collegeAuthorization?.primaryCollegeId ?? collegeAuthorization?.collegeId ?? ''),
    collegeAccess: collegeAccessSnapshot?.revision === getSessionRevision() && collegeAccessSnapshot?.collegeId === selectedCollegeId ? collegeAccessSnapshot.value : null,
    loading,
    error,
    isContextReady,
    // Colleges
    colleges,
    activeColleges,
    selectedCollegeId,
    selectedCollege,
    college: selectedCollege,
    collegeId: selectedCollegeId,
    // Campuses
    refreshCampuses,
    campuses,
    activeCampuses,
    selectedCampusId,
    selectedCampus,
    campus: selectedCampus,
    campusId: selectedCampusId,
    campusModeActive,
    selectCampus,
    // Academic Years
    academicYears,
    activeAcademicYears,
    currentAcademicYear,
    selectedAcademicYear,
    selectedAcademicYearId,
    academicYear: selectedAcademicYear,
    academicYearId: selectedAcademicYearId,
    isHistoricalYear,
    // Actions
    applyAcademicContext,
    setContext: applyAcademicContext,
    setAcademicContext: applyAcademicContext,
    selectAcademicYear: (yearOrId) => {
      const yrId = typeof yearOrId === 'object' ? String(yearOrId?.id ?? yearOrId?.academicYearId ?? '') : String(yearOrId)
      applyAcademicContext(selectedCollegeId, yrId)
    },
    resetToActiveAcademicYear: () => {
      if (currentAcademicYear) {
        const yrId = String(currentAcademicYear.id ?? currentAcademicYear.academicYearId ?? '')
        applyAcademicContext(selectedCollegeId, yrId)
      }
    },
    // Hierarchy Entities
    departments: scopeRecords(departments),
    activeDepartments,
    courses: scopeRecords(courses),
    activeCourses,
    branches: scopeRecords(branches),
    activeBranches,
    semesters: scopeRecords(semesters),
    activeSemesters,
    sections: scopeRecords(sections),
    activeSections,
    // Helpers
    getCoursesForDepartment,
    getBranchesForCourse,
    getSemestersForCourse,
    getSectionsForScope,
    resolveNames,
    refreshHierarchy: loadHierarchy,
  }

  return (
    <AcademicContext.Provider value={value}>
      {children}
    </AcademicContext.Provider>
  )
}

export const useAcademic = () => {
  const context = useContext(AcademicContext)
  if (!context) {
    throw new Error('useAcademic must be used within an AcademicProvider')
  }
  return context
}

export const useOptionalAcademic = () => useContext(AcademicContext)

export const useAcademicContext = useAcademic

export default AcademicContext
