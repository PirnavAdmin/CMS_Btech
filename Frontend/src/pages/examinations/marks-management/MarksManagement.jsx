import PublicationGrades from './PublicationGrades'
import { useScreenAccess } from '../../../auth/ScreenAccess'
import NativeMarksDialog from '../../../components/ViewDialog'
import { NavLink as react_router_domImports_NavLink, Link as react_router_domImports_Link, Navigate as react_router_domImports_Navigate, useSearchParams } from 'react-router-dom'
import { FiCheckSquare as fiImports_FiCheckSquare, FiEdit3 as fiImports_FiEdit3, FiUploadCloud as fiImports_FiUploadCloud, FiUser as fiImports_FiUser, FiFileText as fiImports_FiFileText, FiSearch as fiImports_FiSearch, FiX as fiImports_FiX, FiCheck as fiImports_FiCheck, FiEye as fiImports_FiEye, FiEdit2 as fiImports_FiEdit2, FiPlus as fiImports_FiPlus, FiTrash2 as fiImports_FiTrash2, FiBookOpen as fiImports_FiBookOpen, FiAlertCircle as fiImports_FiAlertCircle } from 'react-icons/fi'
import SearchableSelectImports_default, { ProjectSelect as SearchableSelectImports_ProjectSelect } from '../../../components/SearchableSelect'
import { useMemo as reactImports_useMemo, useState as reactImports_useState, useCallback as reactImports_useCallback, useEffect as reactImports_useEffect, useRef as reactImports_useRef } from 'react'
import DashboardLayoutImports_default from '../../../layouts/DashboardLayout'
import PageHeaderImports_default from '../../../components/PageHeader'
import FilterPanelImports_default from '../../../components/FilterPanel'
import ExportMenuImports_default from '../../../components/ExportMenu'
import TablePaginationImports_default from '../../../components/TablePagination'
import EmptyStateImports_default from '../../../components/EmptyState'
import { marksApi as apiEndpointsImports_marksApi, facultyApi as apiEndpointsImports_facultyApi, facultySubjectAllocationApi as apiEndpointsImports_facultySubjectAllocationApi, subjectApi as apiEndpointsImports_subjectApi, sectionAssignmentApi as apiEndpointsImports_sectionAssignmentApi } from '../../../api/apiEndpoints'
import StatusBadgeImports_default from '../../../components/StatusBadge'
import ViewDialogImports_default from '../../../components/ViewDialog'
import { useAcademic as AcademicContextImports_useAcademic } from '../../../context/AcademicContext'
import { getAccessToken, getUserRole as authImports_getUserRole } from '../../../auth/auth'
import { createOrVerifyMark, importVerifiedMarks, marksWorkflowPayload as marksWorkflowImports_marksWorkflowPayload, marksSaveErrorMessage, resolveAuthorizedMarksExam, scopeMarksExams, clearMarksAssessmentDependents } from '../../../utils/marksWorkflow'
import { scheduledMarks } from './scheduledMarks'
import { call as callScopedModule, list as listScopedRecords, rows as scopedResponseRows } from '../../../services/scopedModulesService'
import { showError as toastImports_showError, showSuccess as toastImports_showSuccess } from '../../../utils/toast'
import eventBusImports_default, { ERP_EVENTS as eventBusImports_ERP_EVENTS } from '../../../services/eventBus'
import { teachingService } from '../../../services/portals/teachingService'
import facultyServiceImports_default from '../../../services/facultyService'
import studentServiceImports_default from '../../../services/studentService'
import subjectServiceImports_default from '../../../services/subjectService'
import { expandSubjectMappings } from '../../../utils/subjectApiData.js'
import academicServiceImports_default from '../../../services/academicService'
import { getExamTypes as examServiceImports_getExamTypes } from '../../../services/examService'
import { fetchExamTypes as collegeApiImports_fetchExamTypes } from '../../../auth/collegeApi'
import './MarksManagement.css'

const UploadMarksIcon = fiImports_FiUploadCloud
const ReviewResultsIcon = fiImports_FiEye
const MarksLink = react_router_domImports_Link
const ALL_PUBLICATION_EXAMS = 'all'
const EMPTY_EXAM_LIST = Object.freeze([])
const OUTSIDE_SCOPE_EXAM_MESSAGE = 'The selected examination is not valid for your authorized college. Please select a valid examination.'

function marksHandoffPath(path, examId, studentId) {
  if (!/^[1-9]\d*$/.test(String(examId))) return null
  const query = new URLSearchParams({ examId: String(examId) })
  if (/^[1-9]\d*$/.test(String(studentId))) query.set('studentId', String(studentId))
  return `${path}?${query}`
}

function ReviewResultLink({ examId, studentId, iconOnly = false }) {
  const to = marksHandoffPath('/results', examId, studentId)
  if (!to) return null
  if (iconOnly) {
    return <MarksLink className="table-action-btn marks-entry-row-action" to={to} aria-label="Review results" title="Review results">
      <ReviewResultsIcon aria-hidden="true" />
    </MarksLink>
  }
  return <MarksLink className="erp-btn erp-btn--secondary" to={to}>Review results</MarksLink>
}

function usePublishedMarks(enabled, collegeId, academicYearId, revision) {
  const [publication, setPublication] = reactImports_useState({ scope: '', keys: null, error: '' })
  const scope = collegeId + ':' + academicYearId
  reactImports_useEffect(() => {
    if (!enabled || !collegeId || !academicYearId) return
    let active = true
    listScopedRecords('results', { collegeId, academicYearId }).then(rows => {
      if (!active) return
      const keys = new Set(rows.filter(row => String(row.collegeId) === String(collegeId) && String(row.academicYearId) === String(academicYearId))
        .flatMap(row => (row.records || []).map(subject => [row.examId, row.studentId, subject.subjectId].join(':'))))
      setPublication({ scope, keys, error: '' })
    }).catch(error => {
      if (active) setPublication({ scope, keys: null, error: error.message || 'Publication status could not be loaded.' })
    })
    return () => { active = false }
  }, [enabled, scope, collegeId, academicYearId, revision])
  return enabled && publication.scope === scope ? publication : { keys: null, error: '' }
}

const isOfficiallyPublished = (row, keys) => keys?.has([row.examId, row.studentId, row.subjectId].join(':'))

function hasMarksReviewerRole(allowed = ['SUPERADMIN', 'COLLEGEADMIN', 'PRINCIPAL', 'HOD']) {
  try {
    const payload = getAccessToken()?.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(payload))
    const roles = [claims.role, claims.roles, claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].flat()
    return roles.some(role => allowed.includes(String(role).toUpperCase().replace(/[ _-]/g, '')))
  } catch {
    return false
  }
}

function MarksWorkspaceHeader({ records, unavailable, publishedKeys, publish = false, compact = publish }) {
  const counts = { Draft: 0, Submitted: 0, Approved: 0, Published: 0 }
  for (const record of records) {
    const status = String(record.workflowStatus || record.status || '').toUpperCase()
    if (status === 'DRAFT') counts.Draft += 1
    if (['SUBMITTED', 'PENDING', 'UNDER_REVIEW'].includes(status)) counts.Submitted += 1
    const published = status === 'PUBLISHED' || isOfficiallyPublished(record, publishedKeys)
    if (status === 'APPROVED' && !published) counts.Approved += 1
    if (published) counts.Published += 1
  }
  return <PageHeaderImports_default
    className="marks-module-page-header"
    title="Marks Management"
    subtitle={compact ? undefined : 'Manage marks entry, submissions, approvals and result publication.'}
    compactSummary={(publish ? ['Approved', 'Published'] : Object.keys(counts)).map(label => ({
      label,
      value: unavailable || (label === 'Published' && !publishedKeys && counts[label] === 0) ? '—' : counts[label],
    }))}
  />
}

function downloadMarksTemplate(rows = []) {
  const escapeCell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  const csv = [
    'ExamId,SectionId,StudentCode,SubjectCode,MarksObtained,MaxMarks,Grade,Remarks',
    ...rows.map(row => row.map(escapeCell).join(',')),
  ].join('\r\n') + '\r\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'marks-upload-template.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// MarksModuleNav screen and private helpers.
const MarksModuleNavScreen = (() => {
const NavLink = react_router_domImports_NavLink
const FiCheckSquare = fiImports_FiCheckSquare
const FiEdit3 = fiImports_FiEdit3
const modules = [
  { label: 'Marks Entry', description: 'Record assessments', to: '/marks-management/marks-entry', icon: FiEdit3 },
  { label: 'Submitted Marks', to: '/marks-management/submitted-marks', icon: fiImports_FiFileText },
  { label: 'Marks Approval', to: '/marks-management/marks-approval', icon: FiCheckSquare },
  { label: 'Publish Results', to: '/marks-management/publish-results', icon: fiImports_FiBookOpen },
]

function MarksModuleNav() {
  return (
    <div className="marks-nav-strip">
      <nav className="marks-clean-nav" aria-label="Marks management workflows">
        {modules.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) => (isActive ? 'active' : '')}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

return { default: MarksModuleNav }
})()

// BulkMarksUpload screen and private helpers.
const BulkMarksUploadScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useMemo = reactImports_useMemo
const useState = reactImports_useState
const useEffect = reactImports_useEffect
const FiFileText = fiImports_FiFileText
const FiSearch = fiImports_FiSearch
const FiUploadCloud = fiImports_FiUploadCloud
const FiX = fiImports_FiX
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const MarksModuleNav = MarksModuleNavScreen.default
const FilterPanel = FilterPanelImports_default
const ExportMenu = ExportMenuImports_default
const TablePagination = TablePaginationImports_default
const EmptyState = EmptyStateImports_default
const marksApi = apiEndpointsImports_marksApi
const showError = toastImports_showError
const showSuccess = toastImports_showSuccess

const PAGE_SIZE = 10
const normalized = value => String(value ?? '').trim().toLowerCase()

const countDelimiter = (line, delimiter) => {
  let count = 0
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (quoted && line[index + 1] === '"') index += 1
      else quoted = !quoted
    } else if (!quoted && line[index] === delimiter) count += 1
  }
  return count
}

const parseDelimitedFile = (text, filename) => {
  const source = text.replace(/^\uFEFF/, '')
  if (!source.trim()) throw new Error('The selected file is empty.')

  const extension = filename.split('.').pop()?.toLowerCase()
  const sample = source.split(/\r?\n/, 1)[0]
  const delimiter = extension === 'tsv'
    ? '\t'
    : [',', '\t', ';'].sort((left, right) => countDelimiter(sample, right) - countDelimiter(sample, left))[0]
  const matrix = []
  let record = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"'
        index += 1
      } else quoted = !quoted
    } else if (!quoted && character === delimiter) {
      record.push(cell)
      cell = ''
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      record.push(cell)
      matrix.push(record)
      record = []
      cell = ''
    } else cell += character
  }
  if (cell.length || record.length) {
    record.push(cell)
    matrix.push(record)
  }

  const nonEmptyRows = matrix.filter(row => row.some(value => String(value).trim()))
  if (!nonEmptyRows.length) throw new Error('The selected file does not contain a header row.')

  const headerRow = nonEmptyRows[0]
  const usedKeys = new Map()
  const columns = headerRow.map((value, index) => {
    const label = String(value).trim() || `Column ${index + 1}`
    const base = label.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `column_${index + 1}`
    const occurrence = (usedKeys.get(base) || 0) + 1
    usedKeys.set(base, occurrence)
    const key = `field_${index}_${base}${occurrence > 1 ? `_${occurrence}` : ''}`
    return { key, value: key, label }
  })

  const rows = nonEmptyRows.slice(1).map((values, index) => ({
    __bulkRowId: `upload-row-${index}`,
    ...Object.fromEntries(columns.map((column, columnIndex) => [column.key, String(values[columnIndex] ?? '').trim()])),
  }))
  return { columns, rows }
}

function BulkMarksUpload({ onClose, onImported, pendingImports }) {
  const academic = AcademicContextImports_useAcademic()
  return <BulkMarksWorkspace key={`${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}`} academic={academic} pendingImports={pendingImports} onClose={onClose} onImported={onImported} />
}

function BulkMarksWorkspace({ academic, pendingImports, onClose, onImported }) {
  const { canAction } = useScreenAccess()
  const canImport = canAction('/marks-management/bulk-marks-upload', 'create')
  const canUpdate = canAction('/marks-management/bulk-marks-upload', 'edit')
  const canExport = canAction('/marks-management/marks-entry', 'export')
  const uploadLock = reactImports_useRef(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploadScope, setUploadScope] = useState(null)
  const [fileName, setFileName] = useState('')
  const [columns, setColumns] = useState([])
  const [rows, setRows] = useState([])
  const [uploadPreview, setUploadPreview] = useState(null)
  const [fileError, setFileError] = useState('')
  const [reading, setReading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [examLoading, setExamLoading] = useState(true)
  const [examLoadError, setExamLoadError] = useState('')
  const [exams, setExams] = useState([])
  const [isDragging, setIsDragging] = useState(false)
  const [previewMode, setPreviewMode] = useState('')
  const [uploadComplete, setUploadComplete] = useState(false)
  const [query, setQuery] = useState('')
  const [columnFilters, setColumnFilters] = useState({})
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    const request = academic.selectedCollegeId && academic.selectedAcademicYearId
      ? listScopedRecords('exams', { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId })
      : Promise.reject(new Error('Select a working college and academic year to load examinations.'))
    setExams([])
    setExamLoading(true)
    setExamLoadError('')
    request
      .then(result => {
        if (active) setExams(scopeMarksExams(result, { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId }))
      })
      .catch(error => {
        if (active) setExamLoadError(error.message || 'Examinations could not be loaded.')
      })
      .finally(() => {
        if (active) setExamLoading(false)
      })
    return () => { active = false }
  }, [academic.selectedCollegeId, academic.selectedAcademicYearId])

  const columnOptions = useMemo(() => Object.fromEntries(
    columns.map(column => {
      const values = new Map()
      rows.forEach(row => {
        const value = String(row[column.key] ?? '').trim()
        const key = normalized(value)
        if (key && !values.has(key)) values.set(key, value)
      })
      return [column.key, [...values.values()]]
    })
  ), [columns, rows])

  const filteredRows = useMemo(() => rows.filter(row => {
    const searchText = query.trim().toLowerCase()
    const searchMatches = !searchText || columns.some(column => normalized(row[column.key]).includes(searchText))
    const selectedFilters = columns.filter(column => columnFilters[column.key])
    const valueMatches = selectedFilters.every(column =>
      normalized(row[column.key]) === normalized(columnFilters[column.key])
    )
    return searchMatches && valueMatches
  }), [rows, columns, query, columnFilters])
  const visibleRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasFilters = Boolean(query || Object.values(columnFilters).some(Boolean))

  const uploadFile = async input => {
    const file = input?.target?.files?.[0] || input?.dataTransfer?.files?.[0]
    if (input?.target) input.target.value = ''
    if (!file) return
    setFileError('')
    setUploadScope(null)
    setUploadPreview(null)
    setColumns([])
    setRows([])
    setFileName('')
    setSelectedFile(null)
    setUploadComplete(false)
    setPreviewMode('')
    setQuery('')
    setColumnFilters({})
    setPage(1)
    setReading(true)
    try {
      if (!file.size) throw new Error('The selected file is empty.')
      if (examLoading) throw new Error('Examinations are still loading. Try uploading the file again in a moment.')
      if (examLoadError) throw new Error(examLoadError)
      if (!exams.length) throw new Error('No examinations are available in the working college and academic year.')
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file smaller than 10 MB.')
      const isWorkbook = /\.xlsx$/i.test(file.name)
      if (!isWorkbook && !/\.(csv|tsv|txt)$/i.test(file.name)) {
        throw new Error('Choose an XLSX, CSV, TSV, or TXT marks file.')
      }

      let preview
      let previewColumns
      let previewRows
      if (isWorkbook) {
        const { default: readXlsxFile } = await import('read-excel-file/browser')
        const workbookRows = await readXlsxFile(file)
        const headerKeys = (workbookRows[0] || []).map(value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
        const examIndex = headerKeys.findIndex(value => ['examid', 'examinationid'].includes(value))
        const sectionIndex = headerKeys.findIndex(value => value === 'sectionid')
        if (examIndex < 0) throw new Error('Add an ExamId column to the XLSX workbook. Each row must use an examination from the working college and academic year.')
        const workbookData = workbookRows.slice(1).filter(row => row.some(value => String(value ?? '').trim()))
        const workbookScopes = workbookData.map((row, index) => {
          const examId = Number(String(row[examIndex] ?? '').trim())
          const sectionText = sectionIndex < 0 ? '' : String(row[sectionIndex] ?? '').trim()
          const sectionId = sectionText ? Number(sectionText) : undefined
          if (!Number.isSafeInteger(examId) || examId <= 0) throw new Error(`Data row ${index + 1}: ExamId must be a positive number.`)
          if (sectionText && (!Number.isSafeInteger(sectionId) || sectionId <= 0)) throw new Error(`Data row ${index + 1}: SectionId must be a positive number.`)
          return { examId, sectionId }
        })
        const examIds = [...new Set(workbookScopes.map(scopeRow => scopeRow.examId))]
        const sectionIds = [...new Set(workbookScopes.map(scopeRow => scopeRow.sectionId).filter(Boolean))]
        if (examIds.length !== 1 || sectionIds.length > 1) throw new Error('Each file must contain rows for one examination and one section.')
        const scope = { examId: examIds[0], sectionId: sectionIds[0] }
        if (!exams.some(exam => String(exam.examId) === String(scope.examId))) throw new Error('The ExamId in this file must match an examination in the working college and academic year.')
        preview = await marksApi.upload(file, scope, true)
        setUploadScope(scope)
        setSelectedFile(file)
        setPreviewMode('workbook')
        previewColumns = [
          { key: 'rowNumber', label: 'Data Row' },
          { key: 'studentCode', label: 'Student Code' },
          { key: 'subjectCode', label: 'Subject Code' },
          { key: 'errorCode', label: 'Issue' },
          { key: 'message', label: 'Validation detail' },
        ]
        previewRows = (Array.isArray(preview?.errors) ? preview.errors : []).map((row, index) => ({
          __bulkRowId: `upload-error-${index}`,
          validationStatus: 'Rejected',
          rowNumber: row.rowNumber,
          studentCode: row.studentCode,
          subjectCode: row.subjectCode,
          errorCode: row.errorCode,
          message: row.message,
        }))
      } else {
        const parsed = parseDelimitedFile(await file.text(), file.name)
        const columnFor = (...names) => parsed.columns.find(column =>
          names.includes(column.label.toLowerCase().replace(/[^a-z0-9]/g, '')),
        )
        const studentColumn = columnFor('studentcode', 'studentid', 'registrationnumber', 'rollnumber')
        const subjectColumn = columnFor('subjectcode', 'subjectid')
        const marksColumn = columnFor('marksobtained', 'marks', 'studentmarks')
        const examColumn = columnFor('examid', 'examinationid')
        const sectionColumn = columnFor('sectionid')
        const maximumColumn = columnFor('maxmarks', 'maximummarks')
        const gradeColumn = columnFor('grade')
        const remarksColumn = columnFor('remarks')
        if (!studentColumn || !subjectColumn || !marksColumn) {
          throw new Error('Required columns: StudentCode, SubjectCode, MarksObtained, and ExamId.')
        }
        if (!examColumn) throw new Error('Add an ExamId column to this file. Each file must contain rows for one examination.')
        const scopeByRow = parsed.rows.map((row, index) => {
          const fileExamId = examColumn ? String(row[examColumn.key] || '').trim() : ''
          const examId = Number(fileExamId)
          const sectionValue = sectionColumn ? String(row[sectionColumn.key] || '').trim() : ''
          const sectionId = sectionValue ? Number(sectionValue) : undefined
          if (!Number.isSafeInteger(examId) || examId <= 0) throw new Error(`Data row ${index + 1}: ExamId must be a positive number.`)
          if (sectionValue && (!Number.isSafeInteger(sectionId) || sectionId <= 0)) throw new Error(`Data row ${index + 1}: SectionId must be a positive number.`)
          return { examId, sectionId }
        })
        const examIds = [...new Set(scopeByRow.map(scopeRow => scopeRow.examId))]
        const sectionIds = [...new Set(scopeByRow.map(scopeRow => scopeRow.sectionId).filter(Boolean))]
        if (examIds.length !== 1 || sectionIds.length > 1) {
          throw new Error('Each file must contain rows for one examination and one section.')
        }
        const scope = { examId: examIds[0], sectionId: sectionIds[0] }
        if (!exams.some(exam => String(exam.examId) === String(scope.examId))) throw new Error('The ExamId in this file must match an examination in the working college and academic year.')
        setUploadScope(scope)
        const requestRows = parsed.rows.map((row, index) => {
          const marksValue = row[marksColumn.key]
          const maximumValue = maximumColumn ? row[maximumColumn.key] : ''
          const marksObtained = Number(marksValue)
          const maxMarks = Number(maximumValue)
          if (!String(marksValue || '').trim() || !Number.isFinite(marksObtained)) throw new Error(`Data row ${index + 1}: MarksObtained must be numeric.`)
          if (String(maximumValue || '').trim() && !Number.isFinite(maxMarks)) throw new Error(`Data row ${index + 1}: MaxMarks must be numeric.`)
          return {
            studentCode: row[studentColumn.key],
            subjectCode: row[subjectColumn.key],
            marksObtained,
            ...(String(maximumValue || '').trim() ? { maxMarks } : {}),
            ...(gradeColumn ? { grade: row[gradeColumn.key] } : {}),
            ...(remarksColumn ? { remarks: row[remarksColumn.key] } : {}),
          }
        })
        preview = await marksApi.bulkPreview({ examId: scope.examId, sectionId: scope.sectionId, rows: requestRows })
        setPreviewMode('delimited')
        const errorsByRow = new Map((Array.isArray(preview?.errors) ? preview.errors : []).map(error => [Number(error.rowNumber), error]))
        previewColumns = [
          { key: 'rowNumber', label: 'Data Row' },
          ...parsed.columns,
          { key: 'validationStatus', label: 'Validation' },
          { key: 'validationMessage', label: 'Validation detail' },
        ]
        previewRows = parsed.rows.map((row, index) => {
          const validationError = errorsByRow.get(index + 1)
          return {
            ...row,
            rowNumber: index + 1,
            validationStatus: validationError ? 'Rejected' : 'Ready',
            validationMessage: validationError?.message || 'Passed server validation.',
          }
        })
      }

      setColumns(previewColumns)
      setRows(previewRows)
      setUploadPreview(preview)
      setFileName(file.name)
      setQuery('')
      setColumnFilters({})
      setPage(1)
    } catch (error) {
      setFileError(error.message || 'Could not preview this file.')
      setSelectedFile(null)
      setUploadScope(null)
      setUploadPreview(null)
      setColumns([])
      setRows([])
      setFileName('')
      setPreviewMode('')
      showError(error)
    } finally {
      setReading(false)
    }
  }

  const confirmUpload = async () => {
    if (!canImport || uploadLock.current || !selectedFile || !uploadPreview || Number(uploadPreview.validRows) < 1 || Number(uploadPreview.rejectedRows) !== 0) return
    if (!uploadScope?.examId || !exams.some(exam => String(exam.examId) === String(uploadScope.examId))) return setFileError('Reload the examination preview before importing.')
    uploadLock.current = true
    setUploading(true)
    setFileError('')
    try {
      const result = await importVerifiedMarks(marksApi, selectedFile, {
        ...uploadScope,
        upsertDrafts: canUpdate,
      }, pendingImports.current, { exams, collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId })
      showSuccess(`Marks upload completed: ${result.insertedRows || 0} inserted, ${result.updatedRows || 0} updated, ${result.rejectedRows || 0} rejected.`)
      setUploadPreview(result)
      setUploadComplete(true)
      onImported?.()
      setSelectedFile(null)
      setUploadScope(null)
      setRows(Array.isArray(result.errors) ? result.errors.map((row, index) => ({
        __bulkRowId: `upload-error-${index}`,
        validationStatus: 'Rejected',
        rowNumber: row.rowNumber,
        studentCode: row.studentCode,
        subjectCode: row.subjectCode,
        errorCode: row.errorCode,
        message: row.message,
      })) : [])
    } catch (error) {
      setFileError(error.message || 'The workbook could not be uploaded.')
      showError(error)
    } finally {
      uploadLock.current = false
      setUploading(false)
    }
  }

  const clearPreview = () => {
    setSelectedFile(null)
    setUploadScope(null)
    setFileName('')
    setColumns([])
    setRows([])
    setUploadPreview(null)
    setQuery('')
    setColumnFilters({})
    setPage(1)
    setFileError('')
    setPreviewMode('')
    setUploadComplete(false)
  }
  const clearFilters = () => {
    setQuery('')
    setColumnFilters({})
    setPage(1)
  }

  return (
    <NativeMarksDialog title="Upload Marks" subtitle="Validate marks before importing them as drafts."
      maxWidth="900px" busy={uploading} onClose={onClose} showExport={false}
      className="marks-bulk-dialog" footerContent={<button type="button" className="erp-btn erp-btn--secondary" disabled={uploading} onClick={onClose}>Close</button>}>
      <section className="marks-management-bulk-marks-upload">
        <article className="erp-card bulk-marks-upload-card">
          <header className="erp-card-header bulk-marks-upload-card__header">
            <div>

              <h2 className="erp-card-title">Upload Marks File</h2>
              <p className="erp-card-subtitle">Include an ExamId in your file, validate the workbook, and review every row before import.</p>
            </div>
            <div className="bulk-marks-upload-card__actions">
              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => downloadMarksTemplate()}><FiFileText /> Download CSV template</button>
              {fileName && <button type="button" className="erp-btn erp-btn--secondary bulk-marks-upload-clear" onClick={clearPreview}><FiX /> Clear file</button>}
            </div>
          </header>

          <div className="bulk-marks-upload-context bulk-marks-upload-guidance"><p>{examLoading ? "Loading examinations..." : examLoadError || (exams.length ? "Include an ExamId column in your file. Use one examination from the working college and academic year." : "No examinations are available in the working college and academic year. Create an examination before importing marks.")}</p></div>

          <label
            className={`bulk-marks-upload-dropzone${reading ? ' is-reading' : ''}${isDragging ? ' is-dragging' : ''}`}
            onDragOver={event => { event.preventDefault(); setIsDragging(true) }}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false) }}
            onDrop={event => { event.preventDefault(); setIsDragging(false); uploadFile(event) }}
          >
            <input type="file" accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values,text/plain" onChange={uploadFile} disabled={reading || uploading} />
            <span className="bulk-marks-upload-dropzone__icon"><FiUploadCloud /></span>
            <span className="bulk-marks-upload-dropzone__text"><strong>{reading ? 'Validating your file…' : isDragging ? 'Drop the file to begin validation' : fileName || 'Drop a marks file here'}</strong><small>{reading ? 'Checking each row against the examination ID in your file.' : 'XLSX files can be imported. CSV, TSV, and TXT files are available for validation preview.'}</small></span>
            <span className="erp-btn erp-btn--primary bulk-marks-upload-browse">{reading ? 'Validating…' : 'Browse files'}</span>
          </label>
          {uploadPreview && <div className="bulk-marks-upload-status" role="status">
            <p><strong>{uploadComplete ? 'Import completed' : previewMode === 'workbook' ? 'Workbook validated' : 'Preview validated'}</strong><span>{uploadPreview.totalRows} rows · {uploadPreview.validRows} ready · {uploadPreview.rejectedRows} need attention</span></p>
            {canImport && selectedFile && uploadPreview.validRows > 0 && Number(uploadPreview.rejectedRows) === 0 && <button type="button" className="erp-btn erp-btn--primary" onClick={confirmUpload} disabled={uploading}>{uploading ? 'Importing…' : 'Import as Draft'}</button>}
          </div>}
          {fileError && <p className="bulk-marks-upload-error" role="alert">{fileError}</p>}
          {fileName && !fileError && <p className="bulk-marks-upload-status"><FiFileText /><span>{fileName} · {previewMode === 'delimited' ? 'Preview only. Convert the validated file to XLSX to import it.' : uploadComplete ? 'Import finished. Rejected rows remain available below.' : 'Review validation results before importing.'}</span></p>}
        </article>

        {columns.length > 0 && <article className="erp-card bulk-marks-preview-card">
          <header className="erp-card-header bulk-marks-preview-card__header">
            <div><h2 className="erp-card-title">Uploaded Data</h2><p className="erp-card-subtitle">{fileName ? `${filteredRows.length} of ${rows.length} rows shown · ${columns.length} columns` : 'Upload a file to review its rows and validation results.'}</p></div>
          </header>

          <FilterPanel
            active={hasFilters}
            onClear={clearFilters}
            className="bulk-marks-preview-filters"
            actions={canExport ? <ExportMenu rows={filteredRows} columns={columns} title="Upload Validation" filename="marks-validation" scope="All matching rows" /> : null}
          >
            <div className="bulk-marks-search-wrap"><label className="bulk-marks-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Search uploaded marks" placeholder="Search uploaded data" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></label></div>
            {columns.map((column, index) => (
              <label className="bulk-marks-filter" key={column.key}>
                <span title={column.label}>{column.label}</span>
                <ProjectSelect
                  aria-label={`Filter by ${column.label}, column ${index + 1}`}
                  value={columnFilters[column.key] || ''}
                  onChange={event => {
                    setColumnFilters(current => ({
                      ...current,
                      [column.key]: event.target.value,
                    }))
                    setPage(1)
                  }}
                >
                  <option value="">All {column.label}</option>
                  {(columnOptions[column.key] || []).map(value => (
                    <option key={`${column.key}-${value}`} value={value}>{value}</option>
                  ))}
                </ProjectSelect>
              </label>
            ))}
          </FilterPanel>

          {columns.length > 0 && (
            <div className="bulk-marks-table-wrap">
              <table className="erp-table bulk-marks-table">
                <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
                <tbody>{visibleRows.map(row => <tr key={row.__bulkRowId} className={row.validationStatus === 'Rejected' ? 'bulk-marks-row--rejected' : ''}>{columns.map(column => <td key={column.key}>{column.key === 'validationStatus' ? <span className={`bulk-marks-validation-pill${row.validationStatus === 'Rejected' ? ' is-rejected' : ' is-ready'}`}>{row.validationStatus}</span> : row[column.key] || '—'}</td>)}</tr>)}</tbody>
              </table>
              {filteredRows.length === 0 && <EmptyState title={hasFilters ? 'No matching rows' : uploadPreview ? 'No rows need attention' : 'No matching rows'} description={hasFilters ? 'Adjust or clear the filters to see more uploaded data.' : uploadPreview ? 'Every row passed server validation for the examination in this file.' : 'Upload a file to review its validation results.'} />}
            </div>
          )}
          {filteredRows.length > PAGE_SIZE && <TablePagination currentPage={page} totalPages={Math.ceil(filteredRows.length / PAGE_SIZE)} onPageChange={setPage} />}
        </article>}
      </section>
    </NativeMarksDialog>
  )
}

return { default: BulkMarksUpload }
})()

// EditMarks screen and private helpers.
const EditMarksScreen = (() => {
const Link = react_router_domImports_Link
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const MarksModuleNav = MarksModuleNavScreen.default

function EditMarks() {
  return (
    <DashboardLayout>
      <section className="marks-management-edit-marks">
        <PageHeader title="Edit Marks" breadcrumb={[{ label: "Marks Management", link: '/marks-management' }, "Edit Marks"]} />
        <MarksModuleNav />
        <div className="marks-management-edit-marks__content">
          <h2>Edit Marks</h2>
          <p>This screen is ready for implementation.</p>
          <Link to="/marks-management">Back to Marks Management</Link>
        </div>
      </section>
    </DashboardLayout>
  )
}

return { default: EditMarks }
})()

// MarksApproval screen and private helpers.
const MarksApprovalScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useCallback = reactImports_useCallback
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useRef = reactImports_useRef
const useState = reactImports_useState
const FiCheck = fiImports_FiCheck
const FiEye = fiImports_FiEye
const FiSearch = fiImports_FiSearch
const FiX = fiImports_FiX
const marksApi = apiEndpointsImports_marksApi
const facultyApi = apiEndpointsImports_facultyApi
const facultySubjectAllocationApi = apiEndpointsImports_facultySubjectAllocationApi
const subjectApi = apiEndpointsImports_subjectApi
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const MarksModuleNav = MarksModuleNavScreen.default
const FilterPanel = FilterPanelImports_default
const ExportMenu = ExportMenuImports_default
const StatusBadge = StatusBadgeImports_default
const ViewDialog = ViewDialogImports_default
const TablePagination = TablePaginationImports_default
const EmptyState = EmptyStateImports_default
const SearchableSelect = SearchableSelectImports_default
const useAcademic = AcademicContextImports_useAcademic
const getUserRole = authImports_getUserRole
const marksWorkflowPayload = marksWorkflowImports_marksWorkflowPayload
const showError = toastImports_showError
const showSuccess = toastImports_showSuccess
const ERP_EVENTS = eventBusImports_ERP_EVENTS
const eventBus = eventBusImports_default

const PAGE_SIZE = 10
const DASH = '—'
const PUBLISH_FILTER_KEYS = ['academicYear', 'course', 'branch', 'semester', 'section', 'subject', 'exam']
const FILTER_KEYS = [...PUBLISH_FILTER_KEYS, 'faculty']
const FILTER_LABELS = {
  academicYear: 'Academic Year',
  course: 'Course',
  branch: 'Branch',
  semester: 'Semester',
  section: 'Section',
  subject: 'Subject',
  exam: 'Exam',
  faculty: 'Faculty',
}
const approvalColumns = [
  ['subject', 'Subject'],
  ['subjectCode', 'Subject Code'],
  ['faculty', 'Faculty'],
  ['course', 'Course'],
  ['branch', 'Branch'],
  ['semesterSection', 'Semester / Section'],
  ['exam', 'Exam'],
  ['totalStudents', 'Students'],
  ['averageMaximum', 'Average / Maximum Marks'],
  ['submittedAtLabel', 'Submitted On'],
  ['status', 'Status'],
].map(([key, label]) => ({ key, value: key, label }))

const clean = value => String(value ?? '').trim()
const norm = value => clean(value).toLowerCase().replace(/[_-]+/g, ' ')
const pick = (record, ...keys) => {
  for (const key of keys) {
    const value = record?.[key]
    if (value !== undefined && value !== null && clean(value) !== '') return value
  }
  return undefined
}
const toId = value => value === undefined || value === null || clean(value) === '' ? '' : String(value)
const sameId = (left, right) => toId(left) !== '' && toId(right) !== '' && toId(left) === toId(right)
const number = value => value !== undefined && value !== null && clean(value) !== '' && Number.isFinite(Number(value)) ? Number(value) : null
const text = value => value === undefined || value === null || clean(value) === '' ? DASH : String(value)
const numberLabel = value => value === null || value === undefined ? DASH : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })
const findById = (records, id, idKeys = ['id']) => {
  if (!toId(id)) return null
  return (records || []).find(record => idKeys.some(key => sameId(record?.[key], id))) || null
}
const relationId = (record, ...keys) => toId(pick(record, ...keys))
const entityName = (record, ...keys) => pick(record, ...keys)
const withSemesterPrefix = value => {
  const label = clean(value)
  if (!label) return ''
  return /^semester\b/i.test(label) ? label : 'Semester ' + label
}
const submissionDateFormat = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const submissionTimeFormat = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' })
const localDayFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })

function marksTimestamp(value) {
  if (!value) return null
  const timestamp = String(value).trim().replace(' ', 'T')
  const date = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(timestamp) ? `${timestamp}Z` : timestamp)
  return Number.isFinite(date.valueOf()) ? date : null
}

function dateTimeLabel(value) {
  const date = marksTimestamp(value)
  return date ? `${submissionDateFormat.format(date)}, ${submissionTimeFormat.format(date)}` : DASH
}

function SubmissionTimestamp({ value, loading }) {
  const date = marksTimestamp(value)
  if (!date) return <span className="marks-submission-time-empty">{loading ? 'Loading…' : DASH}</span>
  return <time className="marks-submission-time" dateTime={date.toISOString()}>
    <span>{submissionDateFormat.format(date)}</span>
    <small>{submissionTimeFormat.format(date)}</small>
  </time>
}
const dateLabel = value => {
  if (!value) return DASH
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return String(value)
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}
const normalizeStatus = value => {
  const status = norm(value).toUpperCase()
  if (status === 'SUBMITTED' || status === 'PENDING') return 'Pending'
  if (status === 'APPROVED') return 'Approved'
  if (status === 'PUBLISHED') return 'Published'
  if (status === 'UNDER REVIEW') return 'Under Review'
  if (status === 'REJECTED') return 'Rejected'
  return ''
}
const marksStatus = row => normalizeStatus(pick(row, 'workflowStatus', 'status'))

function entityLabel(records, id, directName, idKeys, nameKeys, format = value => value) {
  const direct = clean(directName)
  const entity = findById(records, id, idKeys)
  const resolved = entityName(entity, ...nameKeys)
  if (resolved !== undefined) return String(format(resolved))
  if (direct && !/^\d+$/.test(direct)) return String(format(direct))
  return ''
}

function getAcademicRelation(mark, section, allocation, subject, academic) {
  const courseId = relationId(mark, 'courseId') ||
    relationId(section, 'courseId') || relationId(allocation, 'courseId') || relationId(subject, 'courseId')
  const branchId = relationId(mark, 'branchId') ||
    relationId(section, 'branchId') || relationId(allocation, 'branchId') || relationId(subject, 'branchId')
  const semesterId = relationId(mark, 'semesterId') ||
    relationId(section, 'semesterId') || relationId(allocation, 'semesterId') || relationId(subject, 'semesterId')
  const academicYearId = relationId(mark, 'academicYearId', 'yearId') ||
    relationId(section, 'academicYearId', 'yearId') || relationId(allocation, 'academicYearId', 'yearId') ||
    relationId(subject, 'academicYearId', 'yearId')

  const course = entityLabel(academic.courses, courseId,
    pick(mark, 'courseName', 'course') || pick(section, 'courseName', 'course') ||
    pick(allocation, 'courseName', 'course') || pick(subject, 'courseName', 'course'),
    ['id', 'courseId'], ['courseName', 'name', 'label', 'title'])
  const branch = entityLabel(academic.branches, branchId,
    pick(mark, 'branchName', 'branch') || pick(section, 'branchName', 'branch') ||
    pick(allocation, 'branchName', 'branch') || pick(subject, 'branchName', 'branch'),
    ['id', 'branchId'], ['branchName', 'name', 'label', 'title', 'branchCode'])
  const semesterRaw = pick(mark, 'semesterName', 'semester') || pick(section, 'semesterName', 'semesterNumber', 'semester') ||
    pick(allocation, 'semesterName', 'semesterNumber', 'semester') || pick(subject, 'semesterName', 'semesterNumber', 'semester')
  const semester = entityLabel(academic.semesters, semesterId, semesterRaw,
    ['semesterId', 'id'], ['semesterName', 'name', 'label', 'title', 'semesterNumber'],
    withSemesterPrefix)
  const academicYear = entityLabel(academic.academicYears, academicYearId,
    pick(mark, 'academicYearName', 'academicYear') || pick(section, 'academicYearName', 'academicYear') ||
    pick(allocation, 'academicYearName', 'academicYear') || pick(subject, 'academicYearName', 'academicYear'),
    ['id', 'academicYearId'], ['academicYearName', 'name', 'label', 'title', 'yearName'])

  return { courseId, branchId, semesterId, academicYearId, course, branch, semester, academicYear }
}

function findFacultyAllocation(mark, relation, allocations) {
  const subjectId = relationId(mark, 'subjectId')
  const sectionId = relationId(mark, 'sectionId')
  const relevant = (allocations || []).filter(allocation => {
    const allocationSubjectId = relationId(allocation, 'subjectId')
    if (!subjectId || !allocationSubjectId || allocationSubjectId !== subjectId) return false
    const checks = [
      [sectionId, relationId(allocation, 'sectionId')],
      [relation.academicYearId, relationId(allocation, 'academicYearId', 'yearId')],
      [relation.semesterId, relationId(allocation, 'semesterId')],
      [relation.branchId, relationId(allocation, 'branchId')],
      [relation.courseId, relationId(allocation, 'courseId')],
    ]
    return checks.every(([expected, actual]) => !expected || !actual || expected === actual)
  })
  if (!relevant.length) return null

  const scored = relevant.map(allocation => {
    const checks = [
      [sectionId, relationId(allocation, 'sectionId')],
      [relation.academicYearId, relationId(allocation, 'academicYearId', 'yearId')],
      [relation.semesterId, relationId(allocation, 'semesterId')],
      [relation.branchId, relationId(allocation, 'branchId')],
      [relation.courseId, relationId(allocation, 'courseId')],
    ]
    return { allocation, score: checks.reduce((total, [expected, actual]) => total + (expected && actual && expected === actual ? 1 : 0), 0) }
  })
  const maxScore = Math.max(...scored.map(item => item.score))
  const best = scored.filter(item => item.score === maxScore).map(item => item.allocation)
  const facultyIds = [...new Set(best.map(item => relationId(item, 'facultyId')).filter(Boolean))]
  return facultyIds.length === 1 ? best.find(item => relationId(item, 'facultyId') === facultyIds[0]) : null
}

function actorLabel(value) {
  if (value === undefined || value === null || clean(value) === '') return DASH
  const id = String(value)
  const user = currentUser()
  return id === user.id ? user.name || ('User #' + id) : 'User #' + id
}

function currentUser() {
  try {
    const storage = window.localStorage
    const session = window.sessionStorage
    return {
      id: storage.getItem('btech-user-id') || session.getItem('btech-user-id') || '',
      name: storage.getItem('btech-user-name') || session.getItem('btech-user-name') || '',
    }
  } catch {
    return { id: '', name: '' }
  }
}

function getWorkflowAction(entry) {
  const fromStatus = clean(pick(entry, 'fromStatus')).toUpperCase()
  const toStatus = clean(pick(entry, 'toStatus')).toUpperCase()
  if (toStatus === 'SUBMITTED' && fromStatus === 'REJECTED') return 'Resubmitted'
  if (toStatus === 'SUBMITTED') return 'Submitted'
  if (toStatus === 'APPROVED') return 'Approved'
  if (toStatus === 'REJECTED') return 'Rejected'
  return toStatus || fromStatus || 'Updated'
}

function getResult(row) {
  const explicit = pick(row, 'resultStatus', 'result')
  if (explicit !== undefined && clean(explicit)) return String(explicit)
  const grade = clean(pick(row, 'grade')).toUpperCase()
  if (grade) return ['F', 'FAIL', 'FAILED'].includes(grade) ? 'Fail' : 'Pass'
  const obtained = number(pick(row, 'marksObtained'))
  const passing = number(pick(row, 'passingMarks', 'minimumPassingMarks'))
  if (obtained !== null && passing !== null) return obtained >= passing ? 'Pass' : 'Fail'
  return DASH
}

function getAttendance(row) {
  const direct = pick(row, 'attendanceStatus', 'attendance', 'presence')
  if (direct === true) return 'Present'
  if (direct === false) return 'Absent'
  if (direct !== undefined) return String(direct)
  const isAbsent = pick(row, 'isAbsent', 'absent')
  if (isAbsent === true || String(isAbsent).toLowerCase() === 'true') return 'Absent'
  const marks = clean(pick(row, 'marksObtained')).toUpperCase()
  return ['AB', 'ABSENT'].includes(marks) ? 'Absent' : DASH
}

function getStudentRow(mark, index) {
  const obtainedRaw = pick(mark, 'marksObtained')
  const obtained = number(obtainedRaw)
  const maximum = number(pick(mark, 'maxMarks', 'maximumMarks'))
  const percentage = number(pick(mark, 'percentage')) ??
    (obtained !== null && maximum > 0 ? obtained / maximum * 100 : null)
  return {
    id: toId(pick(mark, 'markId')) || String(index),
    raw: mark,
    rollNumber: text(pick(mark, 'studentCode', 'rollNumber', 'registrationNumber')),
    studentName: text(pick(mark, 'studentName', 'name')),
    marksObtained: obtainedRaw === undefined ? DASH : String(obtainedRaw),
    maximumMarks: maximum === null ? text(pick(mark, 'maxMarks', 'maximumMarks')) : numberLabel(maximum),
    percentage: percentage === null ? DASH : numberLabel(percentage) + '%',
    attendance: getAttendance(mark),
    result: getResult(mark),
    remarks: text(pick(mark, 'remarks')),
    grade: pick(mark, 'grade'),
  }
}

function groupMarkRows(markRows, academic, subjects, allocations, faculty) {
  const groups = new Map()
  for (const mark of markRows || []) {
    const status = marksStatus(mark)
    if (!status) continue

    const examId = relationId(mark, 'examId')
    const subjectId = relationId(mark, 'subjectId')
    const sectionId = relationId(mark, 'sectionId')
    const key = [examId, subjectId, sectionId, relationId(mark, 'facultyId', 'assignedFacultyId'), status].join('|')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(mark)
  }

  return [...groups.entries()].map(([key, rawMarks]) => {
    const mark = rawMarks[0]
    const examId = relationId(mark, 'examId')
    const status = marksStatus(mark)
    const subjectId = relationId(mark, 'subjectId')
    const sectionId = relationId(mark, 'sectionId')
    const section = findById(academic.sections, sectionId, ['id', 'sectionId'])
    const subject = findById(subjects, subjectId, ['id', 'subjectId'])
    const preliminaryRelation = getAcademicRelation(mark, section, null, subject, academic)
    const allocation = findFacultyAllocation(mark, preliminaryRelation, allocations)
    const relation = getAcademicRelation(mark, section, allocation, subject, academic)
    const facultyId = relationId(mark, 'facultyId', 'assignedFacultyId') ||
      relationId(allocation, 'facultyId')
    const facultyRecord = findById(faculty, facultyId, ['id', 'facultyId'])
    const facultyName = pick(mark, 'facultyName') ||
      entityName(facultyRecord, 'facultyName', 'fullName', 'name', 'displayName') ||
      pick(allocation, 'facultyName', 'fullName') || ''
    const subjectName = pick(mark, 'subjectName') ||
      entityName(subject, 'subjectName', 'name', 'title') || ''
    const subjectCode = pick(mark, 'subjectCode') ||
      entityName(subject, 'subjectCode', 'code') || ''
    const sectionName = pick(mark, 'sectionName') ||
      entityName(section, 'sectionName', 'name', 'label') || ''
    const submittedAt = rawMarks.map(row => marksTimestamp(pick(row, 'submittedAt'))).filter(Boolean)
      .sort((left, right) => left - right).at(-1)?.toISOString() || ''
    const studentRows = rawMarks.map(getStudentRow)
    const numericMarks = studentRows.map(row => number(pick(row.raw, 'marksObtained'))).filter(value => value !== null)
    const maxima = rawMarks.map(row => number(pick(row, 'maxMarks', 'maximumMarks'))).filter(value => value !== null)
    const maximumMarks = maxima.length ? Math.max(...maxima) : null
    const average = numericMarks.length ? numericMarks.reduce((total, value) => total + value, 0) / numericMarks.length : null
    const outcomes = studentRows.map(row => row.result.toLowerCase())
    const knownOutcomes = outcomes.filter(value => value !== DASH.toLowerCase())
    const attendance = studentRows.map(row => row.attendance.toLowerCase())
    const knownAttendance = attendance.filter(value => value !== DASH.toLowerCase())
    const enteredCount = studentRows.filter(row => pick(row.raw, 'marksObtained') !== undefined).length
    const enteredBy = [...new Set(rawMarks.map(row => toId(pick(row, 'enteredBy'))).filter(Boolean))]
    const examName = pick(mark, 'examName', 'examCode') || ''
    return {
      id: key,
      rawMarks,
      examId,
      subjectId,
      sectionId,
      facultyId,
      academicYearId: relation.academicYearId,
      courseId: relation.courseId,
      branchId: relation.branchId,
      semesterId: relation.semesterId,
      subject: subjectName,
      subjectCode,
      faculty: clean(facultyName),
      academicYear: relation.academicYear,
      course: relation.course,
      branch: relation.branch,
      semester: relation.semester,
      section: sectionName,
      exam: examName,
      examType: pick(mark, 'examType') || '',
      examCode: pick(mark, 'examCode') || '',
      assessmentType: pick(mark, 'assessmentType') || '',
      examDate: pick(mark, 'examDate', 'examinationDate') || '',
      maximumMarks,
      passingMarks: pick(mark, 'passingMarks', 'minimumPassingMarks'),
      submittedAt,
      submittedAtLabel: dateTimeLabel(submittedAt),
      enteredBy,
      status,
      students: studentRows,
      totalStudents: rawMarks.length,
      enteredCount,
      pendingCount: Math.max(0, rawMarks.length - enteredCount),
      average,
      averageMaximum: (average === null ? DASH : numberLabel(average)) + ' / ' + (maximumMarks === null ? DASH : numberLabel(maximumMarks)),
      highest: numericMarks.length ? Math.max(...numericMarks) : null,
      lowest: numericMarks.length ? Math.min(...numericMarks) : null,
      passed: knownOutcomes.length ? outcomes.filter(value => value.includes('pass') && !value.includes('fail')).length : null,
      failed: knownOutcomes.length ? outcomes.filter(value => value.includes('fail')).length : null,
      absent: knownAttendance.length ? attendance.filter(value => value.includes('absent')).length : null,
      semesterSection: [relation.semester, sectionName].filter(Boolean).join(' / ') || DASH,
      searchText: [subjectName, subjectCode, facultyName, relation.branch, examName].map(clean).join(' ').toLowerCase(),
    }
  })
}


function decisionResultCount(result, action, markIds) {
  const ids = result?.processedMarkIds
  if (Array.isArray(ids)) {
    const processed = new Set(ids.map(toId))
    return markIds.filter(id => processed.has(toId(id))).length
  }
  if (action === 'approve') return Number(result?.processedCount) || 0
  return Number(result?.rejectedCount) || 0
}

async function readConfirmedMarksDecision(collegeId, examId, markIds, targetStatus) {
  try {
    const response = await callScopedModule('marks', {
      query: { collegeId },
      suppressApiFailureNotice: true,
    })
    const confirmed = new Set(scopedResponseRows(response)
      .filter(row => sameId(row.collegeId, collegeId) && sameId(row.examId, examId) &&
        marksStatus(row) === targetStatus)
      .map(row => toId(row.markId)))
    return markIds.every(id => confirmed.has(toId(id)))
  } catch {
    return false
  }
}

function DecisionDialog({ kind, batch, onCancel, onConfirm, busy, error }) {
  const [remarks, setRemarks] = useState('')
  const cancelRef = useRef(null)
  const reject = kind === 'reject'
  const title = reject ? 'Reject Marks' : 'Approve Marks'

  const submit = event => {
    event.preventDefault()
    if (busy || (reject && !remarks.trim())) return
    onConfirm(remarks.trim())
  }

  return (
    <ViewDialog
      className={`marks-approval-decision${reject ? ' marks-approval-decision--reject' : ''}`}
      title={title}
      icon={reject ? FiX : FiCheck}
      onClose={onCancel}
      busy={busy}
      role="alertdialog"
      descriptionId="marks-decision-description"
      initialFocusRef={cancelRef}
      maxWidth="480px"
      showExport={false}
      footerContent={(
        <>
          <button ref={cancelRef} className="erp-btn erp-btn--secondary" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`erp-btn ${reject ? 'erp-btn--danger' : 'erp-btn--primary'}`} type="submit" form="marks-decision-form" disabled={busy || (reject && !remarks.trim())}>
            {busy ? (reject ? 'Rejecting…' : 'Approving…') : title}
          </button>
        </>
      )}
    >
      <p id="marks-decision-description">{reject ? 'Return these marks for correction.' : 'Approved marks will appear in Publish Results.'}</p>
      <dl className="marks-decision-summary">
        <div><dt>Subject</dt><dd>{text(batch.subject)}{batch.subjectCode && <span> · {batch.subjectCode}</span>}</dd></div>
        <div><dt>Exam</dt><dd>{text(batch.exam)}</dd></div>
        <div><dt>Faculty</dt><dd>{text(batch.faculty)}</dd></div>
        <div><dt>Students</dt><dd>{batch.totalStudents}</dd></div>
      </dl>
      <form id="marks-decision-form" onSubmit={submit}>
        <label>
          {reject ? 'Rejection reason' : 'Approval remarks (optional)'}
          <textarea
            className="erp-input"
            rows={2}
            maxLength={500}
            value={remarks}
            onChange={event => setRemarks(event.target.value)}
            required={reject}
            disabled={busy}
            placeholder={reject ? 'Explain what needs correction' : 'Add a note to the approval history'}
          />
        </label>
      </form>
      {error && <p className="marks-decision-error" role="alert">{error}</p>}
    </ViewDialog>
  )
}

function makeOptions(masterRecords, batches, idKeys, nameKeys, batchIdKey, batchNameKey, codeKeys = []) {
  const options = []
  for (const record of masterRecords || []) {
    const id = toId(pick(record, ...idKeys))
    const label = clean(pick(record, ...nameKeys))
    if (!label) continue
    options.push({ value: id || label, label, code: clean(pick(record, ...codeKeys)) })
  }
  for (const batch of batches || []) {
    const label = clean(batch[batchNameKey])
    if (!label || label === DASH) continue
    options.push({
      value: toId(batch[batchIdKey]) || label,
      label,
      code: batchNameKey === 'subject' ? clean(batch.subjectCode) : batchNameKey === 'exam' ? clean(batch.examCode) : '',
    })
  }
  const unique = new Map()
  options.forEach(option => {
    const key = toId(option.value) || norm(option.label)
    if (!unique.has(key)) unique.set(key, option)
  })
  return [...unique.values()].sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric: true }))
}

const batchFilterValue = (batch, key) => toId(batch[`${key}Id`] || batch[key])

function publishFilterState(batches, optionSets, filters) {
  const options = {}
  const values = {}
  let matching = batches
  for (const key of PUBLISH_FILTER_KEYS) {
    const available = new Set(matching.map(batch => batchFilterValue(batch, key)))
    options[key] = optionSets[key].filter(option => available.has(option.value))
    const selected = toId(filters[key])
    values[key] = options[key].some(option => option.value === selected) ? selected : ''
    if (values[key]) matching = matching.filter(batch => batchFilterValue(batch, key) === selected)
  }
  return { options, values, matching }
}

function actorFromHistory(history, target) {
  const events = (history || []).filter(entry => clean(pick(entry, 'toStatus')).toUpperCase() === target)
  if (!events.length) return null
  return events.sort((left, right) =>
    (marksTimestamp(pick(right, 'actionAt'))?.getTime() ?? -Infinity) -
    (marksTimestamp(pick(left, 'actionAt'))?.getTime() ?? -Infinity))[0]
}

function MarksApproval({ mode = 'approval' }) {
  const { selectedCollegeId, selectedAcademicYearId } = useAcademic()
  return <MarksReviewWorkspace key={[mode, selectedCollegeId, selectedAcademicYearId].join(':')} mode={mode} />
}

function MarksReviewWorkspace({ mode }) {
  const { canAction } = useScreenAccess()
  const canExport = canAction('/marks-management/marks-entry', 'export')
  const canReviewResults = canAction('/results', 'create') || canAction('/results', 'edit')
  const [params] = useSearchParams()
  const linkedExam = params.get('examId')
  const examFilter = /^[1-9]\d*$/.test(linkedExam || '') ? linkedExam : ''
  const [approvedExamId, setApprovedExamId] = useState(null)
  const academic = useAcademic()
  const role = getUserRole() || ''
  const hasReviewerRole = hasMarksReviewerRole()
  const canApproveMarks = hasReviewerRole && canAction('/marks-management/marks-entry', 'edit')
  const canDecide = mode === 'approval' && canApproveMarks
  const canViewPublishResults = canApproveMarks || canReviewResults
  const forbidden = role === 'student' || (mode === 'publish' && !canViewPublishResults)
  const { selectedCollegeId, selectedAcademicYearId } = academic
  const ownerId = role === 'faculty' ? currentUser().id : null
  const canPublish = mode === 'publish' && !forbidden && canAction('/results', 'create') &&
    hasMarksReviewerRole(['SUPERADMIN', 'COLLEGEADMIN', 'PRINCIPAL'])
  const [publicationRevision, setPublicationRevision] = useState(0)
  const [publishExamId, setPublishExamId] = useState(null)
  const [publicationFailures, setPublicationFailures] = useState([])
  const [gradeEditorOpen, setGradeEditorOpen] = useState(false)
  const [gradeSaving, setGradeSaving] = useState(false)
  const [gradesSaved, setGradesSaved] = useState(false)
  const canCreateGradePolicy = canAction('/grade-result-management/grade-configuration', 'create')
  const canEditGradePolicy = canAction('/grade-result-management/grade-configuration', 'edit')
  const [publishing, setPublishing] = useState(false)
  const publishInFlight = useRef(false)
  const publicationSelect = useRef(null)
  const publication = usePublishedMarks((canReviewResults || mode === 'publish') && !forbidden && canAction('/results', 'view'),
    selectedCollegeId, selectedAcademicYearId, publicationRevision)
  const historyRequest = useRef(0)

  const [markRows, setMarkRows] = useState([])
  const [subjects, setSubjects] = useState([])
  const [allocations, setAllocations] = useState([])
  const [faculty, setFaculty] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState(mode === 'approval' ? 'Pending' : 'All')
  const [submittedDate, setSubmittedDate] = useState('')
  const [submissionHistoryDates, setSubmissionHistoryDates] = useState(() => new Map())
  const [filters, setFilters] = useState({
    academicYear: '', course: '', branch: '', semester: '', section: '', subject: '', exam: examFilter, faculty: '',
  })
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState(null)
  const [decision, setDecision] = useState(null)
  const [decisionError, setDecisionError] = useState('')
  const [busy, setBusy] = useState(false)
  const reviewerId = toId(currentUser().id)
  const canReviewOwnMarks = role === 'admin' || role === 'super_admin'
  const requiresAnotherReviewer = batch => Boolean(!canReviewOwnMarks && reviewerId && batch?.rawMarks.some(mark => {
    if (toId(pick(mark, 'enteredBy')) === reviewerId) return true
    const markId = toId(pick(mark, 'markId'))
    const latestSubmission = actorFromHistory(batch.submissionEvents?.filter(event => toId(event.__sourceMarkId) === markId), 'SUBMITTED')
    return toId(pick(latestSubmission, 'actionBy')) === reviewerId
  }))
  const ownSubmission = requiresAnotherReviewer(selected)
  const showDecisionActions = mode === 'approval' && selected?.status === 'Pending' &&
    (hasReviewerRole || role === 'admin' || role === 'super_admin')
  const decisionDisabled = !canDecide || busy || ownSubmission || selected?.historyLoading || Boolean(selected?.historyError)
  const decisionNotice = ownSubmission
    ? 'Another authorized reviewer must approve or reject marks you entered or submitted.'
    : !canDecide ? 'This account needs Marks Management edit access to approve or reject marks.' : ''

  const load = useCallback(async () => {
    if (forbidden) {
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError('')
    setSubmissionHistoryDates(new Map())
    const [marksResponse, subjectsResponse, allocationResponse, facultyResponse, examsResponse] = await Promise.allSettled([
      marksApi.list(),
      subjectApi.list(),
      facultySubjectAllocationApi.getAll(),
      facultyApi.getAll(),
      selectedCollegeId && selectedAcademicYearId
        ? listScopedRecords('exams', { collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId })
        : Promise.resolve([]),
    ])
    if (marksResponse.status === 'rejected' || examsResponse.status === 'rejected') {
      const error = marksResponse.reason || examsResponse.reason
      setLoadError(error?.message || 'Submitted marks could not be loaded. Please retry.')
      setMarkRows([])
      showError(error)
    } else {
      const examIdsInScope = new Set(examsResponse.value
        .filter(exam => sameId(exam.collegeId, selectedCollegeId) && sameId(exam.academicYearId, selectedAcademicYearId))
        .map(exam => toId(exam.examId ?? exam.id)))
      const rows = marksResponse.value.filter(row =>
        sameId(row.collegeId, selectedCollegeId) && examIdsInScope.has(toId(row.examId)) &&
        (ownerId === null || sameId(row.enteredBy, ownerId)),
      )
      const examIds = [...new Set(rows
        .filter(row => normalizeStatus(pick(row, 'workflowStatus', 'status')) === 'Pending')
        .map(row => Number(pick(row, 'examId')))
        .filter(id => Number.isSafeInteger(id) && id > 0))]
      const pendingResponses = await Promise.allSettled(
        canDecide ? examIds.map(examId => marksApi.pendingApprovals({ examId })) : [],
      )
      const approvals = new Map(pendingResponses.flatMap(response =>
        response.status === 'fulfilled'
          ? response.value.map(approval => [toId(pick(approval, 'markId')), approval])
          : [],
      ))
      setMarkRows(rows.map(row => {
        const approval = approvals.get(toId(pick(row, 'markId')))
        return approval ? { ...row, approvalId: pick(approval, 'approvalId'), submittedAt: pick(approval, 'submittedAt', 'requestedAt') || pick(row, 'submittedAt') } : row
      }))
      const failedPendingRequest = pendingResponses.find(response => response.status === 'rejected')
      if (failedPendingRequest) {
        setLoadError(failedPendingRequest.reason?.message || 'Pending approvals could not be loaded.')
        showError(failedPendingRequest.reason)
      }
      if (subjectsResponse.status === 'fulfilled') setSubjects(Array.isArray(subjectsResponse.value) ? subjectsResponse.value.flatMap(expandSubjectMappings) : [])
      if (allocationResponse.status === 'fulfilled') setAllocations(Array.isArray(allocationResponse.value) ? allocationResponse.value : [])
      if (facultyResponse.status === 'fulfilled') setFaculty(Array.isArray(facultyResponse.value) ? facultyResponse.value : [])
    }
    setLoading(false)
  }, [forbidden, canDecide, selectedCollegeId, selectedAcademicYearId, ownerId])

  useEffect(() => {
    load()
    const refresh = () => load()
    const unsubscribe = ERP_EVENTS.RESULTS_RECORDED ? eventBus.subscribe(ERP_EVENTS.RESULTS_RECORDED, refresh) : () => {}
    window.addEventListener('focus', refresh)
    return () => {
      unsubscribe?.()
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  const academicCatalog = useMemo(() => ({
    academicYears: academic.academicYears,
    courses: academic.courses,
    branches: academic.branches,
    semesters: academic.semesters,
    sections: academic.sections,
  }), [academic.academicYears, academic.courses, academic.branches, academic.semesters, academic.sections])

  const batches = useMemo(() => groupMarkRows(markRows.map(row => ({
    ...row,
    submittedAt: pick(row, 'submittedAt') || submissionHistoryDates.get(toId(pick(row, 'markId'))) || null,
    workflowStatus: mode === 'publish' && isOfficiallyPublished(row, publication.keys) ? 'PUBLISHED' : pick(row, 'workflowStatus', 'status'),
  })), academicCatalog, subjects, allocations, faculty),
  [markRows, academicCatalog, subjects, allocations, faculty, mode, publication.keys, submissionHistoryDates])

  const optionSets = useMemo(() => ({
    academicYear: makeOptions(academic.academicYears, batches, ['id', 'academicYearId'], ['academicYearName', 'name', 'label', 'title', 'yearName'], 'academicYearId', 'academicYear'),
    course: makeOptions(academic.courses, batches, ['id', 'courseId'], ['courseName', 'name', 'label', 'title'], 'courseId', 'course'),
    branch: makeOptions(academic.branches, batches, ['id', 'branchId'], ['branchName', 'name', 'label', 'title', 'branchCode'], 'branchId', 'branch', ['branchCode', 'code']),
    semester: makeOptions(academic.semesters, batches, ['semesterId', 'id'], ['semesterName', 'name', 'label', 'title', 'semesterNumber'], 'semesterId', 'semester'),
    section: makeOptions(academic.sections, batches, ['id', 'sectionId'], ['sectionName', 'name', 'label', 'title'], 'sectionId', 'section'),
    subject: makeOptions(subjects, batches, ['id', 'subjectId'], ['subjectName', 'name', 'label', 'title'], 'subjectId', 'subject', ['subjectCode', 'code']),
    exam: makeOptions([], batches, ['examId'], ['exam'], 'examId', 'exam', ['examCode']),
    faculty: makeOptions(faculty, batches, ['id', 'facultyId'], ['facultyName', 'fullName', 'name', 'displayName'], 'facultyId', 'faculty'),
  }), [academic.academicYears, academic.courses, academic.branches, academic.semesters, academic.sections, subjects, faculty, batches])

  const publishMode = mode === 'publish'
  const publishBatches = useMemo(() => publishMode
    ? batches.filter(batch => ['Approved', 'Published'].includes(batch.status)) : [], [batches, publishMode])
  const publishFilters = useMemo(() => publishMode
    ? publishFilterState(publishBatches, optionSets, filters) : null, [publishMode, publishBatches, optionSets, filters])
  const selectedFilters = publishFilters?.values ?? filters

  const scopedRows = useMemo(() => {
    return publishFilters?.matching ?? batches.filter(batch => FILTER_KEYS.every(key =>
      !filters[key] || batchFilterValue(batch, key) === toId(filters[key])))
  }, [batches, filters, publishFilters])

  const searchedRows = useMemo(() => scopedRows.filter(batch => {
    const statusMatches = statusFilter === 'All' || batch.status === statusFilter
    const query = norm(search)
    return statusMatches && (!query || batch.searchText.includes(query))
  }), [scopedRows, statusFilter, search])

  const rows = useMemo(() => !submittedDate ? searchedRows : searchedRows.filter(batch => batch.rawMarks.some(mark => {
    const date = marksTimestamp(pick(mark, 'submittedAt'))
    return date && localDayFormat.format(date) === submittedDate
  })), [searchedRows, submittedDate])

  const pageCount = Math.max(1, Math.ceil(rows.length / rowsPerPage))
  const activePage = Math.min(page, pageCount)
  const visibleRows = useMemo(() => rows.slice((activePage - 1) * rowsPerPage, activePage * rowsPerPage), [rows, activePage, rowsPerPage])

  const marksNeedingSubmissionTime = useMemo(() => [...new Set((submittedDate ? searchedRows : visibleRows)
    .flatMap(batch => batch.rawMarks)
    .filter(mark => !pick(mark, 'submittedAt'))
    .map(mark => toId(pick(mark, 'markId')))
    .filter(id => id && !submissionHistoryDates.has(id)))], [submittedDate, searchedRows, visibleRows, submissionHistoryDates])

  useEffect(() => {
    if (loading || !marksNeedingSubmissionTime.length) return
    let active = true
    // Older API deployments omit the timestamp from the marks list.
    const markIds = marksNeedingSubmissionTime.slice(0, 8)
    Promise.allSettled(markIds.map(async id => pick(actorFromHistory(await marksApi.approvalHistory(id), 'SUBMITTED'), 'actionAt') || null))
      .then(results => {
        if (!active) return
        setSubmissionHistoryDates(current => new Map([...current, ...results.map((result, index) => [markIds[index], result.status === 'fulfilled' ? result.value : false])]))
      })
    return () => { active = false }
  }, [loading, marksNeedingSubmissionTime])

  const dateFilterError = submittedDate && searchedRows.some(batch => batch.rawMarks.some(mark =>
    !pick(mark, 'submittedAt') && submissionHistoryDates.get(toId(pick(mark, 'markId'))) === false))
  const activeFilterCount = Object.values(selectedFilters).filter(Boolean).length + Number(Boolean(submittedDate)) +
    Number(statusFilter !== (mode === 'approval' ? 'Pending' : 'All'))
  const emptyMessage = search.trim() || activeFilterCount ? 'No submissions match the current filters.' : {
    publish: 'No approved results available for publication.',
    approval: 'No submissions awaiting approval.',
    submitted: 'No marks submitted yet.',
  }[mode]

  const setField = (key, value) => {
    const next = { ...selectedFilters, [key]: value }
    setFilters(publishMode ? publishFilterState(publishBatches, optionSets, next).values : next)
    setPage(1)
  }

  const closeDetails = () => {
    historyRequest.current += 1
    setSelected(null)
  }

  const openDetails = async batch => {
    const requestId = ++historyRequest.current
    const canReadHistory = canDecide || canAction('/marks-management/marks-entry', 'edit')
    setSelected({ ...batch, history: [], submissionEvents: [], historyLoading: canReadHistory, historyError: '' })
    if (!canReadHistory || !batch.rawMarks.length) return

    const responses = await Promise.allSettled(batch.rawMarks.map(async mark => {
      const [detail, history] = await Promise.all([
        marksApi.get(pick(mark, 'markId')),
        marksApi.approvalHistory(pick(mark, 'markId')),
      ])
      return { detail, history, approvalId: mark.approvalId }
    }))
    if (requestId !== historyRequest.current) return
    const detailedMarks = responses.flatMap(response => {
      if (response.status !== 'fulfilled') return []
      return [{ ...response.value.detail, approvalId: response.value.approvalId }]
    })
    const events = responses.flatMap((response, index) => {
      if (response.status !== 'fulfilled' || !Array.isArray(response.value.history)) return []
      return response.value.history.map(entry => ({ ...entry, __sourceMarkId: pick(batch.rawMarks[index], 'markId') }))
    })
    const grouped = new Map()
    events.forEach(entry => {
      const timestamp = pick(entry, 'actionAt')
      const key = [
        pick(entry, 'fromStatus'), pick(entry, 'toStatus'), pick(entry, 'actionBy'),
        marksTimestamp(timestamp)?.toISOString() || '', pick(entry, 'remarks'),
      ].map(value => clean(value)).join('|')
      const current = grouped.get(key)
      if (current) current.markCount += 1
      else grouped.set(key, { ...entry, markCount: 1 })
    })
    const history = [...grouped.values()].sort((left, right) => new Date(pick(left, 'actionAt')) - new Date(pick(right, 'actionAt')))
    const anyFailed = responses.some(response => response.status === 'rejected')
    const refreshedBatch = detailedMarks.length
      ? groupMarkRows(detailedMarks, academicCatalog, subjects, allocations, faculty).find(item => item.id === batch.id)
      : null
    setSelected(current => current?.id === batch.id
      ? {
        ...current,
        rawMarks: anyFailed ? current.rawMarks : detailedMarks,
        students: refreshedBatch?.students || current.students,
        history,
        submissionEvents: events,
        historyLoading: false,
        historyError: anyFailed ? 'Some mark details or approval history could not be loaded.' : '',
      }
      : current)
  }

  const startDecision = (kind, batch) => {
    if (busy || !canDecide || batch.status !== 'Pending' || requiresAnotherReviewer(batch) || batch.historyLoading || batch.historyError) return
    closeDetails()
    setDecisionError('')
    setDecision({ kind, batch })
  }

  const confirmDecision = async remarks => {
    if (busy || !decision || !canDecide) return
    const { kind: action, batch } = decision
    setBusy(true)
    setDecisionError('')
    setApprovedExamId(null)
    try {
      const payload = marksWorkflowPayload(action, batch.rawMarks, remarks)
      const sectionId = Number(batch.sectionId)
      const subjectId = Number(batch.subjectId)
      if (Number.isSafeInteger(sectionId) && sectionId > 0) payload.sectionId = sectionId
      if (Number.isSafeInteger(subjectId) && subjectId > 0) payload.subjectId = subjectId

      const approvalId = batch.rawMarks.length === 1 && Number(batch.rawMarks[0].approvalId)
      const workflowStatus = action === 'approve' ? 'APPROVED' : 'REJECTED'
      const targetStatus = normalizeStatus(workflowStatus)
      const request = (path, method, body) => callScopedModule(path, {
        method, body, suppressApiFailureNotice: true,
      })
      const runWorkflow = () => request(`marks/workflow/${action}`, 'POST', payload)
      const verifyDecision = () => readConfirmedMarksDecision(
        selectedCollegeId, payload.examId, payload.markIds, targetStatus,
      )

      let response
      let confirmed = false
      try {
        if (approvalId) {
          const expectedVersion = Number(pick(batch.rawMarks[0], 'versionNo'))
          try {
            response = await request(`marks/approvals/${approvalId}`, 'PATCH', {
              status: workflowStatus,
              remarks: payload.remarks,
              ...(Number.isSafeInteger(expectedVersion) && expectedVersion > 0 ? { expectedVersion } : {}),
            })
          } catch (error) {
            if (![404, 405].includes(error.status)) throw error
            response = await runWorkflow()
          }
        } else {
          response = await runWorkflow()
        }
      } catch (error) {
        if (error.status >= 400 && error.status < 500) throw error
        confirmed = await verifyDecision()
        if (!confirmed) throw error
      }

      const result = response?.data?.data ?? response?.data ?? response
      const completed = decisionResultCount(result, action, payload.markIds)
      const errors = Array.isArray(result?.errors) ? result.errors : []
      if (!confirmed && !errors.length && completed !== payload.markIds.length)
        confirmed = await verifyDecision()

      if (!confirmed && (errors.length || completed !== payload.markIds.length)) {
        const details = errors.map(error => error?.message || error?.errorCode).filter(Boolean).join(' ')
        showError(details || 'Could not confirm the decision for all selected marks. Review the refreshed list before retrying.')
        setDecision(null)
        await load()
        return
      }

      const confirmedIds = new Set(payload.markIds.map(toId))
      setMarkRows(current => current.map(row => confirmedIds.has(toId(row.markId))
        ? { ...row, workflowStatus, approvalStatus: workflowStatus }
        : row))
      if (action === 'approve') setApprovedExamId(payload.examId)
      setDecision(null)
      showSuccess(action === 'approve' ? 'Marks approved successfully.' : 'Marks rejected successfully.')
    } catch (error) {
      if (error.status === 409) {
        showError(error)
        setDecision(null)
        await load()
      } else {
        setDecisionError(error.backendMessage || error.message || 'The decision could not be saved. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  const approvedExamIds = new Set(batches.filter(batch => batch.status === 'Approved').map(batch => toId(batch.examId)))
  const publicationOptions = canPublish ? optionSets.exam.filter(({ value }) =>
    /^[1-9]\d*$/.test(value) && approvedExamIds.has(value)) : []
  const publishAll = publishExamId === ALL_PUBLICATION_EXAMS
  const publicationTargets = publicationOptions.filter(({ value }) => publishAll
    ? !publicationFailures.length || publicationFailures.some(failure => failure.value === value)
    : value === publishExamId)
  const publicationExamIds = new Set(publicationTargets.map(target => target.value))
  const publicationYearIds = new Set(batches
    .filter(batch => publicationExamIds.has(toId(batch.examId)))
    .map(batch => toId(batch.academicYearId))
    .filter(Boolean))
  const gradeYearId = publicationYearIds.size === 1 ? [...publicationYearIds][0] : null
  const canManagePublicationGrades = canPublish && Boolean(selectedCollegeId && gradeYearId) &&
    (canCreateGradePolicy || canEditGradePolicy)
  const canConfirmPublication = !loading && !loadError && publicationTargets.length > 0 && !gradeEditorOpen && !gradeSaving

  function closePublicationDialog() {
    setPublishExamId(null)
    setGradeEditorOpen(false)
    setGradesSaved(false)
  }

  const publishExam = async () => {
    if (!canConfirmPublication || publishInFlight.current) return
    publishInFlight.current = true
    setGradesSaved(false)
    setPublishing(true)
    try {
      const failures = []
      let completed = 0
      let lastMessage = ''
      for (const exam of publicationTargets) {
        try {
          const response = await callScopedModule('results/publish', {
            method: 'POST',
            query: { collegeId: selectedCollegeId },
            body: { examId: Number(exam.value), collegeId: Number(selectedCollegeId) },
            ...(publishAll ? { suppressApiFailureNotice: true } : {}),
          })
          lastMessage = response.message
          completed += 1
        } catch (error) {
          failures.push({ ...exam, message: error.backendMessage || error.message || 'Results could not be published. Try again.' })
        }
      }
      if (completed) {
        showSuccess(completed === 1 ? lastMessage || 'Examination results published successfully.'
          : `Publication completed for ${completed} examinations.`)
        setPublicationRevision(revision => revision + 1)
      }
      setPublicationFailures(failures)
      if (!failures.length) closePublicationDialog()
    } finally {
      setPublishing(false)
      publishInFlight.current = false
    }
  }

  const statusTag = status => <StatusBadge value={status === 'Pending' ? 'Submitted' : status} />
  const detailHistory = selected?.history || []
  const approvedEvent = actorFromHistory(detailHistory, 'APPROVED')
  const rejectedEvent = actorFromHistory(detailHistory, 'REJECTED')
  const submittedEvent = detailHistory.filter(entry => clean(pick(entry, 'toStatus')).toUpperCase() === 'SUBMITTED')
    .sort((left, right) => new Date(pick(right, 'actionAt')) - new Date(pick(left, 'actionAt')))[0]
  const submittedBy = selected?.enteredBy?.length
    ? [...new Set(selected.enteredBy.map(actorLabel))].join(', ')
    : actorLabel(pick(submittedEvent, 'actionBy'))
  const approvalRemarks = approvedEvent ? text(pick(approvedEvent, 'remarks')) : DASH
  const rejectionReason = rejectedEvent ? text(pick(rejectedEvent, 'remarks')) : DASH

  const detailFields = selected ? [
    ['Academic Year', text(selected.academicYear)],
    ['Course', text(selected.course)],
    ['Branch', text(selected.branch)],
    ['Semester', text(selected.semester)],
    ['Section', text(selected.section)],
    ['Subject', text(selected.subject)],
    ['Subject Code', text(selected.subjectCode)],
    ['Faculty', text(selected.faculty)],
    ['Exam', text(selected.exam)],
    ['Exam Type', text(selected.examType)],
    ['Assessment Type', text(selected.assessmentType)],
    ['Maximum Marks', selected.maximumMarks === null ? DASH : numberLabel(selected.maximumMarks)],
    ['Passing Marks', text(selected.passingMarks)],
    ['Exam Date', dateLabel(selected.examDate)],
    ['Submitted By', submittedBy],
    ['Submitted On', dateTimeLabel(pick(submittedEvent, 'actionAt') || selected.submittedAt)],
    ['Current Status', statusTag(selected.status)],
    ...(selected.status === 'Approved' ? [
      ['Approved By', actorLabel(pick(approvedEvent, 'actionBy'))],
      ['Approved On', dateTimeLabel(pick(approvedEvent, 'actionAt'))],
      ['Approval Remarks', approvalRemarks],
    ] : []),
    ...(selected.status === 'Rejected' ? [
      ['Rejected By', actorLabel(pick(rejectedEvent, 'actionBy'))],
      ['Rejected On', dateTimeLabel(pick(rejectedEvent, 'actionAt'))],
      ['Rejection Reason', rejectionReason],
    ] : []),
  ] : []

  const filterFields = (publishMode ? PUBLISH_FILTER_KEYS : FILTER_KEYS).map(key => {
    const allLabel = key === 'branch' ? 'All branches' : 'All ' + FILTER_LABELS[key].toLowerCase() + 's'
    return <div className="marks-approval-filter" key={key}>
      <span className="marks-approval-filter-label">{FILTER_LABELS[key]}</span>
      <SearchableSelect
        label={FILTER_LABELS[key]}
        value={selectedFilters[key]}
        options={publishFilters ? [{ value: '', label: allLabel }, ...publishFilters.options[key]] : optionSets[key]}
        minMenuWidth={publishMode ? 205 : undefined}
        onChange={value => setField(key, value)}
        placeholder={allLabel}
        searchPlaceholder={'Search ' + FILTER_LABELS[key].toLowerCase()}
      />
    </div>
  })

  const exportRows = rows.map(row => ({
    ...row,
    averageMaximum: row.averageMaximum,
    submittedAtLabel: row.submittedAtLabel,
  }))

  const compactReview = mode === 'publish' || mode === 'submitted'
  const tableTitle = { publish: 'Results by assessment', submitted: 'Submitted Marks', approval: 'Approval Queue' }[mode]

  return (
    <DashboardLayout>
      <section className={`marks-management-marks-approval${compactReview ? ' marks-review-compact' : ''}${mode === 'submitted' ? ' marks-review-submitted' : ''}`}>
        <MarksWorkspaceHeader records={markRows} unavailable={loading || Boolean(loadError) || forbidden} publishedKeys={publication.keys} publish={mode === 'publish'} compact={compactReview} />
        <MarksModuleNav />
        {mode === 'publish' && !forbidden && publication.error && <p className="marks-publication-note" role="alert">{publication.error}</p>}
        {approvedExamId && <div className="erp-card marks-workflow-handoff" role="status">
          <span>Marks approved successfully.</span>
          <MarksLink className="erp-btn erp-btn--secondary" to={marksHandoffPath('/marks-management/publish-results', approvedExamId)}>View in Publish Results</MarksLink>
        </div>}

        {forbidden ? (
          <article className="erp-card marks-approval-forbidden">
            <EmptyState title="Access restricted" description="Your permissions do not allow access to this view." />
          </article>
        ) : (
          <>
            <article className="erp-card marks-approval-table-card">
              {!compactReview && <header className="erp-card-header">
                <div>
                  <h2 id="marks-review-heading" className="erp-card-title">{tableTitle}</h2>
                  <p className="erp-card-subtitle">{rows.length} matching {rows.length === 1 ? 'submission' : 'submissions'}</p>
                </div>
              </header>}
              {canPublish && <div className="marks-workflow-handoff">
                <span>{loading ? 'Loading examinations…' : loadError ? 'Examinations could not be loaded.' : publicationOptions.length
                  ? 'Publish approved results for one examination or all examinations.'
                  : 'No approved results are available to publish.'}</span>
                <button type="button" className="erp-btn erp-btn--primary"
                  disabled={!selectedCollegeId || !publicationOptions.length || loading || Boolean(loadError) || publishing}
                  onClick={() => {
                    setPublicationFailures([])
                    const filteredExam = publicationOptions.find(option => option.value === toId(selectedFilters.exam))
                    setPublishExamId(filteredExam?.value ?? (publicationOptions.length === 1 ? publicationOptions[0].value : ''))
                  }}>
                  Publish Exam Results
                </button>
              </div>}
              <div className="marks-review-toolbar">
                <FilterPanel
                  className="marks-approval-filter-panel"
                  heading={compactReview && (
                    <header className="marks-review-table-heading">
                      <h2 id="marks-review-heading" className="erp-card-title">{tableTitle}</h2>
                      <p>{rows.length} {rows.length === 1 ? 'submission' : 'submissions'}</p>
                    </header>
                  )}
                  activeCount={activeFilterCount}
                  hideClear
                  leadingActions={canExport ? (
                    <ExportMenu
                      rows={exportRows}
                      columns={approvalColumns}
                      title={mode === 'publish' ? 'Results by assessment' : 'Marks submissions'}
                      filename={mode === 'publish' ? 'results-by-assessment' : 'marks-approval-submissions'}
                      scope="Filtered submissions"
                    />
                  ) : null}
                  search={
                    <label className="marks-approval-filter-search">
                      <FiSearch aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search marks submissions"
                        placeholder="Search subject, code, faculty, branch or exam"
                        value={search}
                        onChange={event => { setSearch(event.target.value); setPage(1) }}
                      />
                    </label>
                  }
                  filters={
                    <div className={`marks-approval-dropdown-grid${publishMode ? ' marks-publish-filter-row' : ''}`}>
                      {filterFields}
                      {mode === 'submitted' && <label className="marks-approval-filter">
                        <span className="marks-approval-filter-label">Submitted date</span>
                        <input className="erp-input" type="date" value={submittedDate} onChange={event => { setSubmittedDate(event.target.value); setPage(1) }} />
                      </label>}
                      {!publishMode && <label className="marks-approval-filter marks-approval-status-filter">
                        <span className="marks-approval-filter-label">Approval Status</span>
                        <ProjectSelect value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1) }}>
                          <option>All</option>
                          <option value="Pending">Submitted</option>
                          <option>Under Review</option>
                          <option>Approved</option>
                          <option>Rejected</option>
                          <option>Published</option>
                        </ProjectSelect>
                      </label>}
                    </div>
                  }
                />
              </div>

              {loadError && (
                <div className="marks-approval-error" role="alert">
                  <span>{loadError}</span>
                  <button type="button" className="erp-btn erp-btn--secondary" onClick={load} disabled={loading}>Retry</button>
                </div>
              )}

              {dateFilterError && <p className="marks-publication-note" role="alert">Some submission times could not be loaded. <button type="button" className="erp-btn erp-btn--secondary" onClick={load}>Retry</button></p>}
              {loading || (submittedDate && marksNeedingSubmissionTime.length > 0) ? (
                <p className="marks-approval-loading" role="status">Loading submitted marks…</p>
              ) : !rows.length ? (
                !loadError && !dateFilterError && <p className="marks-compact-empty" role="status">{emptyMessage}</p>
              ) : (
                <>
                  <div className="marks-approval-table-wrap" role="region" aria-labelledby="marks-review-heading" tabIndex={0}>
                    <table className="erp-table marks-approval-table">
                      <thead>
                        <tr>
                          {['Subject', 'Class & Academic', 'Faculty', 'Exam', 'Students', 'Average / Max', 'Submitted On', 'Status', 'Actions'].map(column => (
                            <th key={column} scope="col">{column}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map(batch => (
                          <tr key={batch.id}>
                            <td className="marks-review-cell">
                              {mode === 'approval' && batch.status === 'Pending'
                                ? <button type="button" className="marks-review-subject-button" aria-label={`View Submission for ${text(batch.subject)}`} onClick={() => openDetails(batch)}>{text(batch.subject)}</button>
                                : <strong>{text(batch.subject)}</strong>}
                              {batch.subjectCode && <small>{batch.subjectCode}</small>}
                            </td>
                            <td className="marks-review-cell">
                              <strong>{text([batch.course, batch.branch].filter(Boolean).join(' · '))}</strong>
                              <small>{batch.semesterSection}</small>
                            </td>
                            <td>{text(batch.faculty)}</td>
                            <td>{text(batch.exam)}</td>
                            <td>{batch.totalStudents}</td>
                            <td>{batch.averageMaximum}</td>
                            <td><SubmissionTimestamp value={batch.submittedAt} loading={batch.rawMarks.some(mark =>
                              !pick(mark, 'submittedAt') && !submissionHistoryDates.has(toId(pick(mark, 'markId'))))} /></td>
                            <td>{statusTag(batch.status)}</td>
                            <td className="marks-review-actions">
                              <div className="marks-review-action-group">
                                {mode === 'approval' && batch.status === 'Pending' ? (
                                  <div className="marks-review-decision-actions">
                                    <button type="button" className="erp-btn erp-btn--primary" onClick={() => startDecision('approve', batch)} disabled={!canDecide || busy || requiresAnotherReviewer(batch)}>Approve</button>
                                    <button type="button" className="erp-btn erp-btn--danger" onClick={() => startDecision('reject', batch)} disabled={!canDecide || busy || requiresAnotherReviewer(batch)}>Reject</button>
                                  </div>
                                ) : (
                                  <button type="button" className="marks-approval-view-btn" aria-label={mode === 'submitted' ? 'View Submission' : undefined} onClick={() => openDetails(batch)}>
                                    <FiEye aria-hidden="true" /> {mode === 'publish' ? 'View Marks' : mode === 'submitted' ? 'View' : 'View Submission'}
                                  </button>
                                )}
                                {canReviewResults && ['Approved', 'Published'].includes(batch.status) && <ReviewResultLink examId={batch.examId} studentId={batch.rawMarks.length === 1 ? pick(batch.rawMarks[0], 'studentId') : undefined} />}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(!compactReview || rows.length > PAGE_SIZE) && <div className="marks-approval-pagination">
                    <label>Rows per page <select className="erp-select" value={rowsPerPage} onChange={event => { setRowsPerPage(Number(event.target.value)); setPage(1) }}>
                      {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
                    </select></label>
                    <span>Showing {rows.length ? (activePage - 1) * rowsPerPage + 1 : 0}–{Math.min(activePage * rowsPerPage, rows.length)} of {rows.length}</span>
                    {rows.length > rowsPerPage && (
                      <TablePagination currentPage={activePage} totalPages={pageCount} onPageChange={setPage} />
                    )}
                  </div>}
                </>
              )}
            </article>

            {selected && (
              <ViewDialog
                title="Submission Details"
                showExport={canExport}
                subtitle={[selected.subject, selected.subjectCode].filter(Boolean).join(' · ')}
                onClose={closeDetails}
                maxWidth="1180px"
                footerActions={showDecisionActions ? (
                  <>
                    <button className="erp-btn erp-btn--danger" type="button" onClick={() => startDecision('reject', selected)} disabled={decisionDisabled} aria-describedby={decisionNotice ? 'marks-reviewer-notice' : undefined}>Reject</button>
                    <button className="erp-btn erp-btn--primary" type="button" onClick={() => startDecision('approve', selected)} disabled={decisionDisabled} aria-describedby={decisionNotice ? 'marks-reviewer-notice' : undefined}>Approve</button>
                  </>
                ) : null}
              >
                {showDecisionActions && decisionNotice && (
                  <p id="marks-reviewer-notice" className="marks-publication-note" role="status">{decisionNotice}</p>
                )}
                <dl className="marks-approval-details-grid">
                  {detailFields.map(([name, value]) => (
                    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
                  ))}
                </dl>

                {selected.status === 'Rejected' && (
                  <p className="marks-approval-rejection-note"><strong>Rejection reason:</strong> {rejectionReason}</p>
                )}

                <div className="marks-approval-detail-summary">
                  {[
                    ['Total Students', selected.totalStudents],
                    ['Marks Entered', selected.enteredCount],
                    ['Pending Marks', selected.pendingCount],
                    ['Average Marks', selected.average === null ? DASH : numberLabel(selected.average)],
                    ['Highest Marks', selected.highest === null ? DASH : numberLabel(selected.highest)],
                    ['Lowest Marks', selected.lowest === null ? DASH : numberLabel(selected.lowest)],
                    ['Passed', selected.passed === null ? DASH : selected.passed],
                    ['Failed', selected.failed === null ? DASH : selected.failed],
                    ['Absent', selected.absent === null ? DASH : selected.absent],
                  ].map(([name, value]) => (
                    <div key={name}><small>{name}</small><strong>{value}</strong></div>
                  ))}
                </div>

                <h3 className="marks-approval-section-title">Student Marks Review</h3>
                {selected.students.length ? (
                  <div className="marks-approval-students-wrap">
                    <table className="erp-table marks-approval-students">
                      <thead>
                        <tr>{['S.No', 'Roll Number', 'Student Name', 'Marks Obtained', 'Maximum Marks', 'Percentage', 'Attendance Status', 'Result', 'Remarks'].map(column => <th key={column} scope="col">{column}</th>)}</tr>
                      </thead>
                      <tbody>
                        {selected.students.map((student, index) => (
                          <tr key={student.id}>
                            <td>{index + 1}</td>
                            <td>{student.rollNumber}</td>
                            <td>{student.studentName}</td>
                            <td>{student.marksObtained}</td>
                            <td>{student.maximumMarks}</td>
                            <td>{student.percentage}</td>
                            <td>{student.attendance}</td>
                            <td>{student.result}</td>
                            <td>{student.remarks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="Student marks are unavailable" description="No student marks were returned for this submission." />
                )}

                <h3 className="marks-approval-section-title">Approval History</h3>
                {selected.historyLoading ? (
                  <p className="marks-approval-loading" role="status">Loading approval history…</p>
                ) : selected.historyError ? (
                  <p className="marks-approval-history-empty">{selected.historyError} <button type="button" className="erp-btn erp-btn--secondary" onClick={() => openDetails(selected)}>Retry</button></p>
                ) : detailHistory.length ? (
                  <ol className="marks-approval-history">
                    {detailHistory.map((entry, index) => (
                      <li key={pick(entry, 'historyId') || index}>
                        <span className="marks-approval-history__dot" aria-hidden="true" />
                        <div>
                          <div className="marks-approval-history__head">
                            <strong>{getWorkflowAction(entry)}{entry.markCount > 1 ? ' · ' + entry.markCount + ' marks' : ''}</strong>
                            <time>{dateTimeLabel(pick(entry, 'actionAt'))}</time>
                          </div>
                          <p>{actorLabel(pick(entry, 'actionBy'))}{pick(entry, 'remarks') ? ' · ' + pick(entry, 'remarks') : ''}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="marks-approval-history-empty">No approval history is available from the backend.</p>
                )}
              </ViewDialog>
            )}

            {publishExamId !== null && (
              <ViewDialog
                title="Publish Exam Results"
                onClose={closePublicationDialog}
                busy={publishing || gradeSaving}
                maxWidth={gradeEditorOpen ? '800px' : '480px'}
                showExport={false}
                initialFocusRef={publicationSelect}
                descriptionId="marks-publication-description"
                footerContent={(
                  <>
                    <button type="button" className="erp-btn erp-btn--secondary" disabled={publishing || gradeSaving}
                      onClick={closePublicationDialog}>Cancel</button>
                    <button type="button" className="erp-btn erp-btn--primary" disabled={publishing || !canConfirmPublication}
                      onClick={publishExam}>{publishing ? 'Publishing…' : publishAll && publicationFailures.length ? 'Retry Failed Examinations' : 'Confirm Publish'}</button>
                  </>
                )}
              >
                <label className="marks-approval-filter">
                  <span className="marks-approval-filter-label">Examination</span>
                  <select ref={publicationSelect} value={publishExamId} disabled={publishing || gradeEditorOpen} onChange={event => {
                    setPublishExamId(event.target.value)
                    setPublicationFailures([])
                    setGradesSaved(false)
                  }}>
                    <option value="">Select an examination</option>
                    <option value={ALL_PUBLICATION_EXAMS}>All examinations</option>
                    {publicationOptions.map(({ value, label, code }) => (
                      <option key={value} value={value}>{code ? `${label} (${code})` : label}</option>
                    ))}
                  </select>
                </label>
                <p id="marks-publication-description">{publishAll
                  ? `Publish results across all subjects and sections for ${publicationTargets.length} ${publicationTargets.length === 1 ? 'examination' : 'examinations'} in this academic year.`
                  : 'Publish results across all subjects and sections for the selected examination.'}{' '}
                  Each examination requires full marks approval. Students will be able to view their own published results.
                </p>
                {canManagePublicationGrades && !gradeEditorOpen && (
                  <button type="button" className="erp-btn erp-btn--secondary" disabled={publishing}
                    onClick={() => { setGradesSaved(false); setGradeEditorOpen(true) }}>Manage Grade Scale</button>
                )}
                {gradeEditorOpen && canManagePublicationGrades && <PublicationGrades
                  key={`${selectedCollegeId}:${gradeYearId}`}
                  collegeId={selectedCollegeId}
                  academicYearId={gradeYearId}
                  canCreate={canCreateGradePolicy}
                  canEdit={canEditGradePolicy}
                  onSavingChange={setGradeSaving}
                  onClose={() => setGradeEditorOpen(false)}
                  onSaved={() => { setGradeEditorOpen(false); setGradesSaved(true) }}
                />}
                {gradesSaved && <p role="status">Grade scale saved. You can now confirm publication.</p>}
                {publicationFailures.length > 0 && !gradeEditorOpen && !gradesSaved && <div className="marks-approval-error" role="alert">
                  {publishAll ? <ul>{publicationFailures.map(({ value, label, message }) => (
                    <li key={value}><strong>{label}</strong> — {message}</li>
                  ))}</ul> : publicationFailures[0].message}
                </div>}
              </ViewDialog>
            )}

            {decision && (
              <DecisionDialog
                key={decision.kind + decision.batch.id}
                kind={decision.kind}
                batch={decision.batch}
                onCancel={() => setDecision(null)}
                onConfirm={confirmDecision}
                busy={busy}
                error={decisionError}
              />
            )}
          </>
        )}
      </section>
    </DashboardLayout>
  )
}

return { default: MarksApproval }
})()

// MarksEntry screen and private helpers.
const MarksEntryScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useState = reactImports_useState
const FiEdit2 = fiImports_FiEdit2
const FiPlus = fiImports_FiPlus
const FiSearch = fiImports_FiSearch
const FiCheck = fiImports_FiCheck
const FiTrash2 = fiImports_FiTrash2

const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const EmptyState = EmptyStateImports_default
const ExportMenu = ExportMenuImports_default
const FilterPanel = FilterPanelImports_default
const TablePagination = TablePaginationImports_default
const MarksModuleNav = MarksModuleNavScreen.default
const useAcademic = AcademicContextImports_useAcademic
const marksApi = apiEndpointsImports_marksApi
const showError = toastImports_showError
const showSuccess = toastImports_showSuccess
const marksWorkflowPayload = marksWorkflowImports_marksWorkflowPayload
const facultyService = facultyServiceImports_default
const studentService = studentServiceImports_default
const subjectService = subjectServiceImports_default
const sectionAssignmentApi = apiEndpointsImports_sectionAssignmentApi
const useRef = reactImports_useRef
const FiAlertCircle = fiImports_FiAlertCircle
const fetchExamTypes = collegeApiImports_fetchExamTypes

const columns = [
  { key: 'academicYear', label: 'Academic Year' },
  { key: 'course', label: 'Course' },
  { key: 'branch', label: 'Branch' },
  { key: 'semester', label: 'Semester' },
  { key: 'section', label: 'Section' },
  { key: 'registrationNumber', label: 'Registration Number' },
  { key: 'studentName', label: 'Student Name' },
  { key: 'subjectName', label: 'Subject' },
  { key: 'facultyName', label: 'Faculty Name' },
  { key: 'subjectCode', label: 'Subject Code' },
  { key: 'examType', label: 'Exam Type' },
  { key: 'assessmentType', label: 'Assessment Type' },
  { key: 'examDate', label: 'Exam Date' },
  { key: 'maximumMarks', label: 'Maximum Marks' },
  { key: 'passingMarks', label: 'Passing Marks' },
  { key: 'studentMarks', label: 'Student Marks' },
  { key: 'marksState', label: 'Marks Entry Status' },
  { key: 'examStatus', label: 'Approval Status' },
  { key: 'percentage', label: 'Percentage' },
].map(column => ({
  ...column,
  value: column.key === 'marksState'
    ? row => hasEnteredMarks(row) ? 'Marks entered' : 'Awaiting marks'
    : column.key,
}))

const initialAssessment = {
  examId: '',
  academicYear: '',
  academicYearId: '',
  course: '',
  courseId: '',
  courseCode: '',
  branch: '',
  branchId: '',
  branchCode: '',
  semester: '',
  semesterId: '',
  section: '',
  sectionId: '',
  registrationNumber: '',
  studentName: '',
  studentId: '',
  subject: '',
  subjectId: '',
  facultyName: '',
  subjectCode: '',
  examType: '',
  assessmentType: 'Internal',
  examDate: '',
  maximumMarks: '',
  passingMarks: '',
  studentMarks: '',
}

const fieldOptions = {
  examType: [
    'End Semester Regular Exam',
    'End Semester',
    'Regular',
    'Supplementary Exam',
    'Improvement Exam',
    'Backlog',
    'Mid Semester',
    'Internal Assessment',
    'Continuous Internal Assessment',
    'Practical',
    'Lab/Internal Practical Examination',
    'Viva',
    'Project Evaluation',
    'Special',
  ],
  assessmentType: [
    'Internal',
    'External',
    'Theory',
    'Practical',
    'Laboratory',
    'Project',
    'Viva',
    'Assignment',
    'Quiz',
    'Seminar',
    'Internship',
    'Continuous Assessment',
    'Written',
    'Oral',
  ],
}

const assessmentTypeForExam = (exam, fallback = 'Internal') => {
  const explicitValue = exam?.assessmentType
    || exam?.assessmentTypeName
    || exam?.defaultAssessmentType
    || exam?.assessmentName
    || (Array.isArray(exam?.assessmentTypes) ? exam.assessmentTypes[0] : '')
  const explicitType = typeof explicitValue === 'string'
    ? explicitValue
    : explicitValue?.assessmentTypeName || explicitValue?.typeName || explicitValue?.name || explicitValue?.label || ''
  if (String(explicitType || '').trim()) return String(explicitType).trim()

  const examName = normalized(`${exam?.examTypeName || exam?.examType || ''} ${exam?.examName || exam?.name || ''}`)
  if (/\b(practical|laboratory|lab)\b/.test(examName)) return /\b(laboratory|lab)\b/.test(examName) ? 'Laboratory' : 'Practical'
  if (/\b(viva|oral)\b/.test(examName)) return /\boral\b/.test(examName) ? 'Oral' : 'Viva'
  if (/\b(project|capstone)\b/.test(examName)) return 'Project'
  if (/\bassignment\b/.test(examName)) return 'Assignment'
  if (/\bseminar\b/.test(examName)) return 'Seminar'
  if (/\binternship\b/.test(examName)) return 'Internship'
  if (/\b(internal|mid[- ]?semester|midterm|continuous|quiz|class test)\b/.test(examName)) return 'Internal'
  if (/\b(external|end[- ]?semester|supplementary|improvement|backlog|regular|special|final|university)\b/.test(examName)) return 'External'
  return fallback || 'Internal'
}

const selectFields = new Set([
  'academicYear',
  'course',
  'branch',
  'semester',
  'section',
  'registrationNumber',
  'studentName',
  'subject',
  'subjectCode',
  'facultyName',
  'examType',
  'assessmentType',
])

const entityLabel = (item, keys) =>
  keys
    .map(key => item?.[key])
    .find(
      value =>
        value !== undefined &&
        value !== null &&
        String(value).trim()
    )

const normalized = value =>
  String(value ?? '').trim().toLowerCase()

function markAcademicFields(mark, exam, lookups) {
  const fields = {}
  for (const [key, { rows, names }] of Object.entries(lookups)) {
    const idKey = `${key}Id`
    const id = mark[idKey] || exam?.[idKey]
    const lookup = id && rows.find(item => String(item[idKey] ?? item.id) === String(id))
    const examMatches = !mark[idKey] || String(mark[idKey]) === String(exam?.[idKey])
    const existingLabel = typeof mark[key] === 'string' && !/^\d+$/.test(mark[key].trim()) ? mark[key] : ''
    const displayName = [mark[`${key}Name`], existingLabel, entityLabel(lookup, names), examMatches && exam?.[`${key}Name`]]
      .find(value => typeof value === 'string' && value.trim())
    const semester = lookup?.semesterNumber ?? (examMatches ? exam?.semesterNumber : undefined)
    fields[idKey] = id
    fields[key] = displayName?.trim() || (key === 'semester' && Number(semester) > 0 ? `Semester ${semester}` : '')
  }
  return fields
}

const hasEnteredMarks = row =>
  row?.studentMarks !== undefined && row?.studentMarks !== null && String(row.studentMarks).trim() !== ''

const normalizeExamType = value =>
  normalized(value).replace(/\b(exam|examination)\b/g, '').replace(/\s+/g, ' ').trim()

const sameExamType = (left, right) => {
  const leftName = normalizeExamType(left)
  const rightName = normalizeExamType(right)
  return Boolean(leftName && rightName && (
    leftName === rightName
    || (Math.min(leftName.length, rightName.length) >= 6 && (leftName.includes(rightName) || rightName.includes(leftName)))
  ))
}

const semesterNumber = value =>
  String(value ?? '').match(/\d+/)?.[0] || ''

const uniqueValues = values => {
  const unique = new Map()

  values.forEach(value => {
    const label = String(value ?? '').trim()
    const key = normalized(label)

    if (key && !unique.has(key)) {
      unique.set(key, label)
    }
  })

  return [...unique.values()]
}

const getMarksSummary = ({
  studentMarks,
  maximumMarks,
  passingMarks,
  examStatus: reportedStatus,
}) => {
  const numericValue = value =>
    value == null || String(value).trim() === ''
      ? NaN
      : Number(value)
  const marks = numericValue(studentMarks)
  const maximum = numericValue(maximumMarks)
  const passing = numericValue(passingMarks)
  const hasMarks = Number.isFinite(marks)
  const hasMaximum = Number.isFinite(maximum) && maximum > 0

  const percentage =
    hasMarks &&
      hasMaximum &&
      marks >= 0 &&
      marks <= maximum
      ? `${((marks / maximum) * 100).toFixed(2)}%`
      : ''

  const hasInvalidValues =
    (hasMarks && marks < 0) ||
    (Number.isFinite(maximum) && maximum <= 0) ||
    (Number.isFinite(passing) && (passing < 0 || (hasMaximum && passing > maximum))) ||
    (hasMarks && hasMaximum && marks > maximum)
  const examStatus = reportedStatus || ''

  const examStatusMessage = examStatus
    || (hasInvalidValues ? 'Check values' : 'Awaiting backend review')

  return {
    percentage,
    examStatus,
    examStatusMessage,
    hasInvalidValues,
  }
}

function MarksEntry({ openUpload = false }) {
  const academic = useAcademic()
  const pendingMarks = useRef(new Map())
  const pendingImports = useRef(new Map())
  return <MarksEntryWorkspace key={`${academic.selectedCollegeId || ''}:${academic.selectedAcademicYearId || ''}`} pendingMarks={pendingMarks} pendingImports={pendingImports} openUpload={openUpload} />
}

function MarksEntryWorkspace({ pendingMarks, pendingImports, openUpload }) {
  const [handoff, setHandoff] = useState(null)
  const [showBulkUpload, setShowBulkUpload] = useState(openUpload)
  const [submission, setSubmission] = useState(null)
  const submissionLock = useRef(false)
  const { canAction } = useScreenAccess()
  const canUpload = canAction('/marks-management/bulk-marks-upload', 'create')
  const canCreate = canAction('/marks-management/marks-entry','create'), canEdit = canAction('/marks-management/marks-entry','edit')
  const canExport = canAction('/marks-management/marks-entry', 'export')
  const canReviewResults = canAction('/results', 'create') || canAction('/results', 'edit')
  const ownMarksOnly = authImports_getUserRole() === 'faculty'
  const ownerId = (window.localStorage.getItem('btech-user-id') || window.sessionStorage.getItem('btech-user-id') || '')
  const saveLock = useRef(false)
  const {
    academicYears = [],
    selectedAcademicYear = null,
    courses: academicCourses = [],
    branches = [],
    semesters = [],
    sections = [],
    selectedCollegeId,
    selectedAcademicYearId,
  } = useAcademic()
  const publication = usePublishedMarks(canReviewResults, selectedCollegeId, selectedAcademicYearId)
  const createAssessmentDraft = () => ({
    ...initialAssessment,
    academicYear: entityLabel(selectedAcademicYear, ['academicYearName', 'name', 'academicYear', 'yearName']) || '',
    academicYearId: selectedAcademicYear?.academicYearId || selectedAcademicYear?.id || '',
  })

  const [draftRows, setDraftRows] = useState([])
  const [recordExams, setRecordExams] = useState(() => new Map())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [subjects, setSubjects] = useState([])
  const [students, setStudents] = useState([])
  const [sectionStudents, setSectionStudents] = useState([])
  const [sectionStudentsLoadedFor, setSectionStudentsLoadedFor] = useState('')
  const [sectionStudentsLoading, setSectionStudentsLoading] = useState(false)
  const [sectionStudentsError, setSectionStudentsError] = useState('')
  const [sectionStudentsRetry, setSectionStudentsRetry] = useState(0)
  const [facultyMembers, setFacultyMembers] = useState([])
  const [activeSuggestion, setActiveSuggestion] = useState('')
  const [query, setQuery] = useState('')
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const [filters, setFilters] = useState({
    academicYear: '',
    course: '',
    branch: '',
    semester: '',
    section: '',
    subject: '',
    examType: '',
    assessmentType: '',
    workflowStatus: '',
    marksState: '',
  })

  const [page, setPage] = useState(1)
  const [showAddForm, setShowAddForm] = useState(false)
  const [sectionEntry, setSectionEntry] = useState(false)
  const [rosterMarks, setRosterMarks] = useState({})
  const [rosterErrors, setRosterErrors] = useState({})
  const [examSchedule, setExamSchedule] = useState({ examId: '', rows: [], error: '' })
  const [facultyAllocations, setFacultyAllocations] = useState([])
  const [allocationError, setAllocationError] = useState('')
  const [editingId, setEditingId] = useState('')
  const [submittingMarkId, setSubmittingMarkId] = useState('')
  const [examsList, setExamsList] = useState([])
  const [examDirectoryStatus, setExamDirectoryStatus] = useState('loading')
  const [examDirectoryScope, setExamDirectoryScope] = useState('')
  const [examDirectoryRetry, setExamDirectoryRetry] = useState(0)
  const [examTypesList, setExamTypesList] = useState([])
  const [modalError, setModalError] = useState('')
  const [canRetrySave, setCanRetrySave] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const formRef = useRef(null)
  const [assessment, setAssessment] =
    useState(initialAssessment)
  const examAcademicYearId = assessment.academicYearId || selectedAcademicYearId || ''
  const examScopeKey = `${String(selectedCollegeId || '')}:${String(examAcademicYearId || '')}`
  const currentExamsList = examDirectoryScope === examScopeKey ? examsList : EMPTY_EXAM_LIST
  const currentExamDirectoryStatus = examDirectoryScope === examScopeKey ? examDirectoryStatus : 'loading'

  const toEntryRow = mark => ({
    ...mark,
    id: String(mark.markId),
    registrationNumber: mark.studentCode,
    subject: mark.subjectName,
    subjectName: mark.subjectName,
    examType: mark.examName || mark.examCode,
    maximumMarks: mark.maxMarks,
    studentMarks: mark.marksObtained,
    examStatus: mark.workflowStatus,
    percentage: mark.percentage,
    status: mark.workflowStatus,
  })

  const loadMarks = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const records = await marksApi.list()
      const scopedExams = selectedCollegeId && selectedAcademicYearId
        ? await listScopedRecords('exams', { collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId })
        : null
      const examRows = Array.isArray(scopedExams) ? scopedExams : scopedExams?.items ?? scopedExams?.data ?? []
      const examsById = new Map(scopeMarksExams(examRows, { collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId })
        .map(exam => [String(exam.examId), exam]))
      const scopedRecords = selectedCollegeId && selectedAcademicYearId
        ? records.filter(mark => String(mark.collegeId) === String(selectedCollegeId) && examsById.has(String(mark.examId)) && (!ownMarksOnly || (ownerId && String(mark.enteredBy) === ownerId)))
        : []
      const rows = scopedRecords.map(toEntryRow)
      setRecordExams(examsById)
      setDraftRows(rows)
    } catch (error) {
      setLoadError(error.message || 'Marks could not be loaded.')
      showError(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadMarks() }, [])

  useEffect(() => {
    subjectService
      .getSubjects({ liveOnly: true })
      .then(data =>
        setSubjects(Array.isArray(data) ? data : [])
      )
      .catch(() => setSubjects([]))
  }, [])

  useEffect(() => {
    studentService
      .getAllProfiles()
      .then(data =>
        setStudents(Array.isArray(data) ? data : [])
      )
      .catch(() => setStudents([]))
  }, [])

  useEffect(() => {
    const sectionId = Number(assessment.sectionId)
    if (!Number.isSafeInteger(sectionId) || sectionId <= 0) {
      setSectionStudents([])
      setSectionStudentsLoadedFor('')
      setSectionStudentsError('')
      setSectionStudentsLoading(false)
      return undefined
    }

    let active = true
    setSectionStudents([])
    setSectionStudentsLoadedFor('')
    setSectionStudentsError('')
    setSectionStudentsLoading(true)
    sectionAssignmentApi.listBySection(sectionId)
      .then(rows => {
        if (active) {
          setSectionStudents(Array.isArray(rows) ? rows : [])
          setSectionStudentsLoadedFor(String(sectionId))
        }
      })
      .catch(error => {
        if (active) {
          setSectionStudentsError(error?.message || 'Students assigned to this section could not be loaded.')
        }
      })
      .finally(() => {
        if (active) setSectionStudentsLoading(false)
      })

    return () => { active = false }
  }, [assessment.sectionId, sectionStudentsRetry])

  useEffect(() => {
    facultyService
      .list()
      .then(data =>
        setFacultyMembers(Array.isArray(data) ? data : [])
      )
      .catch(() => setFacultyMembers([]))
  }, [])

  useEffect(() => {
    let current = true
    const scope = { collegeId: selectedCollegeId, academicYearId: examAcademicYearId }
    const scopeKey = `${String(scope.collegeId || '')}:${String(scope.academicYearId || '')}`
    setExamsList([])
    setExamDirectoryScope('')
    if (!scope.collegeId || !scope.academicYearId) {
      setExamDirectoryStatus('ready')
      setExamDirectoryScope(scopeKey)
      return () => { current = false }
    }
    setExamDirectoryStatus('loading')
    listScopedRecords('exams', scope).then(rows => {
      if (!current) return
      setExamsList(scopeMarksExams(rows, scope))
      setExamDirectoryScope(scopeKey)
      setExamDirectoryStatus('ready')
    }).catch(() => {
      if (!current) return
      setExamsList([])
      setExamDirectoryScope(scopeKey)
      setExamDirectoryStatus('error')
    })
    return () => { current = false }
  }, [selectedCollegeId, examAcademicYearId, examDirectoryRetry])

  useEffect(() => {
    fetchExamTypes({ Status: true })
      .then(res => setExamTypesList(Array.isArray(res?.items) ? res.items : []))
      .catch(() => setExamTypesList([]))
  }, [])

  useEffect(() => {
    if (!ownMarksOnly || !selectedCollegeId || !selectedAcademicYearId) return
    let active = true
    async function loadAllocations() {
      try {
        const { facultyId, collegeId } = await teachingService.getFacultyIdentity()
        if (String(collegeId) !== String(selectedCollegeId)) throw new Error('Select your assigned college to enter marks.')
        const rows = await apiEndpointsImports_facultySubjectAllocationApi.getAll({ facultyId })
        if (active) setFacultyAllocations(rows.filter(row =>
          String(row.facultyId) === String(facultyId) &&
          (!row.collegeId || String(row.collegeId) === String(selectedCollegeId)) &&
          (!row.academicYearId || String(row.academicYearId) === String(selectedAcademicYearId)) &&
          ![false, 0, '0', 'Inactive', 'INACTIVE'].includes(row.status),
        ))
      } catch (error) {
        if (active) setAllocationError(error.message || 'Your subject allocations could not be loaded.')
      }
    }
    loadAllocations()
    return () => { active = false }
  }, [ownMarksOnly, selectedCollegeId, selectedAcademicYearId])

  const recordAcademicLookups = useMemo(() => ({
    course: { rows: academicCourses, names: ['courseName', 'name', 'programName', 'title'] },
    branch: { rows: branches, names: ['branchName', 'name', 'title'] },
    semester: { rows: semesters, names: ['semesterName', 'name', 'title'] },
    section: { rows: sections, names: ['sectionName', 'name', 'section', 'code'] },
    academicYear: { rows: selectedAcademicYear ? [...academicYears, selectedAcademicYear] : academicYears, names: ['academicYearName', 'name', 'yearName', 'title'] },
  }), [academicCourses, branches, semesters, sections, academicYears, selectedAcademicYear])

  const allRows = useMemo(() => draftRows.map(row => ({
    ...row,
    ...markAcademicFields(row, recordExams.get(String(row.examId)), recordAcademicLookups),
  })), [draftRows, recordExams, recordAcademicLookups])

  const academicOptions = useMemo(
    () => ({
      academicYear: academicYears
        .map(item =>
          entityLabel(item, [
            'academicYearName',
            'name',
            'academicYear',
            'yearName',
          ])
        )
        .filter(Boolean),

      course: academicCourses
        .map(item =>
          entityLabel(item, [
            'courseName',
            'name',
            'course',
            'programName',
            'title',
          ])
        )
        .filter(Boolean),

      branch: branches
        .map(item =>
          entityLabel(item, [
            'branchName',
            'name',
            'branch',
            'title',
          ])
        )
        .filter(Boolean),

      semester: semesters
        .map(item =>
          entityLabel(item, [
            'semesterName',
            'name',
            'semesterNumber',
            'semester',
          ])
        )
        .filter(Boolean),

      section: sections
        .map(item =>
          entityLabel(item, [
            'sectionName',
            'name',
            'section',
            'code',
          ])
        )
        .filter(Boolean),

      registrationNumber: students
        .map(
          item =>
            item.registrationNumber ||
            item.application?.registrationNumber ||
            item.application?.number ||
            item.academic?.registrationNumber ||
            item.academic?.rollNumber
        )
        .filter(Boolean),

      studentName: students
        .map(
          item =>
            item.fullName ||
            item.personal?.fullName ||
            item.name ||
            item.studentName
        )
        .filter(Boolean),

      facultyName: facultyMembers
        .map(item =>
          entityLabel(item, [
            'fullName',
            'facultyName',
            'name',
          ])
        )
        .filter(Boolean),

      subject: [],

      subjectCode: [],

      examType: [
        ...fieldOptions.examType,
        ...subjects
          .map(item => item.examType)
          .filter(Boolean),
      ],

      assessmentType: [
        ...fieldOptions.assessmentType,
        ...subjects
          .map(item => item.assessmentType)
          .filter(Boolean),
      ],

      examDate: subjects
        .map(
          item =>
            item.examDate ||
            item.lastExamDate
        )
        .filter(Boolean),

      maximumMarks: subjects
        .flatMap(item => [
          item.internalMarks,
          item.externalMarks,
          item.maximumMarks,
          item.maxMarks,
        ])
        .filter(
          value =>
            value !== '' &&
            value != null
        ),

      passingMarks: subjects
        .flatMap(item => [
          item.passingMarks,
          item.internalPassingMarks,
          item.externalPassingMarks,
          item.minimumPassingMarks,
          item.minPassingMarks,
        ])
        .filter(
          value =>
            value !== '' &&
            value != null
        ),
    }),
    [
      academicYears,
      academicCourses,
      branches,
      semesters,
      sections,
      subjects,
      students,
      facultyMembers,
    ]
  )

  const filterOptions = useMemo(
    () => ({
      academicYear: uniqueValues([
        ...academicOptions.academicYear,
        ...allRows.map(row => row.academicYear),
      ]),

      course: uniqueValues([
        ...academicOptions.course,
        ...allRows.map(row => row.course),
      ]),

      branch: uniqueValues([
        ...academicOptions.branch,
        ...allRows.map(row => row.branch),
      ]),

      semester: uniqueValues([
        ...academicOptions.semester,
        ...allRows.map(row => row.semester),
      ]),

      section: uniqueValues([
        ...academicOptions.section,
        ...allRows.map(row => row.section),
      ]),

      subject: uniqueValues([
        ...subjects.map(item =>
          entityLabel(item, [
            'subjectName',
            'name',
          ])
        ),
        ...allRows.map(
          row =>
            row.subjectName ||
            row.subject
        ),
      ]),

      examType: uniqueValues([
        ...fieldOptions.examType,
        ...subjects.map(
          item => item.examType
        ),
        ...allRows.map(
          row => row.examType
        ),
      ]),

      assessmentType: uniqueValues([
        ...fieldOptions.assessmentType,
        ...subjects.map(
          item => item.assessmentType
        ),
        ...allRows.map(
          row => row.assessmentType
        ),
      ]),
      workflowStatus: uniqueValues(allRows.map(row => row.workflowStatus || row.status || row.examStatus)),
      marksState: ['Marks entered', 'Awaiting marks'],
    }),
    [
      academicOptions,
      allRows,
      subjects,
    ]
  )

  const filtered = useMemo(
    () =>
      allRows.filter(row => {
        const searchText = [
          row.studentName,
          row.registrationNumber,
          row.subjectCode,
          row.subjectName || row.subject,
          row.facultyName || row.faculty?.fullName || row.faculty?.facultyName || row.faculty?.name || row.faculty,
          row.examType,
          row.course,
          row.branch,
          row.semester,
          row.section,
          row.academicYear,
          row.workflowStatus,
          row.status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()

        const rowValues = {
          academicYear:
            row.academicYear,

          course: row.course,

          branch: row.branch,

          semester: row.semester,

          section: row.section,

          subject:
            row.subjectName ||
            row.subject,

          examType: row.examType,

          assessmentType:
            row.assessmentType,

          workflowStatus: row.workflowStatus || row.status || row.examStatus,

          marksState: hasEnteredMarks(row) ? 'Marks entered' : 'Awaiting marks',
        }

        return (
          (!query ||
            searchText.includes(
              query.toLowerCase()
            )) &&
          Object.entries(filters).every(
            ([key, value]) =>
              !value ||
              normalized(
                rowValues[key]
              ) === normalized(value)
          )
        )
      }),
    [
      allRows,
      query,
      filters,
    ]
  )

  const visible = filtered.slice(
    (page - 1) * rowsPerPage,
    page * rowsPerPage
  )

  const setFilter = (
    key,
    value
  ) => {
    setFilters(current => ({
      ...current,
      [key]: value,
    }))

    setPage(1)
  }

  const clearFilters = () => {
    setQuery('')

    setFilters({
      academicYear: '',
      course: '',
      branch: '',
      semester: '',
      section: '',
      subject: '',
      examType: '',
      assessmentType: '',
      workflowStatus: '',
      marksState: '',
    })

    setPage(1)
  }

  const hasFilters = Boolean(
    query ||
    Object.values(filters).some(Boolean)
  )

  const appliedFilterLabels = [
    ...(query ? [`Search: ${query.trim().slice(0, 24)}${query.trim().length > 24 ? '…' : ''}`] : []),
    ...Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => `${({
        academicYear: 'Year', course: 'Course', branch: 'Branch', semester: 'Semester',
        section: 'Section', subject: 'Subject', examType: 'Exam', assessmentType: 'Assessment',
        workflowStatus: 'Approval', marksState: 'Marks',
      })[key]}: ${value}`),
  ]

  const enteredMarksCount = filtered.filter(hasEnteredMarks).length
  const firstVisibleRow = filtered.length ? (page - 1) * rowsPerPage + 1 : 0
  const lastVisibleRow = Math.min(page * rowsPerPage, filtered.length)

  useEffect(() => {
    const pageCount = Math.max(1, Math.ceil(filtered.length / rowsPerPage))
    if (page > pageCount) setPage(pageCount)
  }, [filtered.length, page, rowsPerPage])

  const eligibleSubjects = useMemo(
    () =>
      subjects.filter(subject => {
        const selectedBranch =
          branches.find(
            item =>
              normalized(
                entityLabel(item, [
                  'name',
                  'branchName',
                  'branch',
                ])
              ) ===
              normalized(
                assessment.branch
              ) ||
              normalized(item.id) ===
              normalized(
                assessment.branch
              )
          )

        const selectedSemester =
          semesters.find(
            item =>
              normalized(
                entityLabel(item, [
                  'semesterName',
                  'name',
                  'semesterNumber',
                ])
              ) ===
              normalized(
                assessment.semester
              ) ||
              normalized(item.id) ===
              normalized(
                assessment.semester
              ) ||
              semesterNumber(
                entityLabel(item, [
                  'semesterName',
                  'name',
                  'semesterNumber',
                ])
              ) ===
              semesterNumber(
                assessment.semester
              )
          )

        const subjectBranchId =
          subject.branchId ??
          subject.branchID

        const subjectBranchName =
          subject.branchName ||
          (typeof subject.branch ===
            'string'
            ? subject.branch
            : '')

        const subjectSemesterId =
          subject.semesterId ??
          subject.semesterID

        const subjectSemesterName =
          subject.semesterName ||
          (typeof subject.semester ===
            'string'
            ? subject.semester
            : '')

        const branchMatches =
          !assessment.branch ||
          (selectedBranch &&
            subjectBranchId != null
            ? normalized(
              subjectBranchId
            ) ===
            normalized(
              selectedBranch.id ??
              selectedBranch.branchId
            )
            : normalized(
              subjectBranchName
            ) ===
            normalized(
              assessment.branch
            ))

        const semesterMatches =
          !assessment.semester ||
          (selectedSemester &&
            subjectSemesterId != null
            ? normalized(
              subjectSemesterId
            ) ===
            normalized(
              selectedSemester.id ??
              selectedSemester.semesterId
            )
            : semesterNumber(
              subjectSemesterName ||
              subjectSemesterId
            ) ===
            semesterNumber(
              assessment.semester
            ))

        return (
          branchMatches &&
          semesterMatches &&
          (!ownMarksOnly || facultyAllocations.some(row =>
            String(row.subjectId) === String(subject.subjectId ?? subject.id) &&
            (!assessment.sectionId || String(row.sectionId) === String(assessment.sectionId)),
          ))
        )
      }),
    [
      subjects,
      branches,
      semesters,
      ownMarksOnly,
      facultyAllocations,
      assessment.sectionId,
      assessment.branch,
      assessment.semester,
    ]
  )

  const suggestionOptions = {
    ...academicOptions,

    subject: eligibleSubjects
      .map(item =>
        entityLabel(item, [
          'subjectName',
          'name',
        ])
      )
      .filter(Boolean),

    subjectCode: eligibleSubjects
      .map(item => item.subjectCode)
      .filter(Boolean),
  }

  const savedAssessmentOptions = useMemo(() => ({
    academicYear: allRows.map(row => row.academicYear),
    course: allRows.map(row => row.course),
    branch: allRows.map(row => row.branch),
    semester: allRows.map(row => row.semester),
    section: allRows.map(row => row.section),
    registrationNumber: allRows.map(row => row.registrationNumber),
    studentName: allRows.map(row => row.studentName),
    subject: allRows.map(row => row.subjectName || row.subject),
    facultyName: allRows.map(row => row.facultyName || row.faculty?.fullName || row.faculty?.facultyName || row.faculty?.name || row.faculty),
    subjectCode: allRows.map(row => row.subjectCode),
    examType: allRows.map(row => row.examType),
    assessmentType: allRows.map(row => row.assessmentType),
    examDate: allRows.map(row => row.examDate),
    maximumMarks: allRows.flatMap(row => [row.maximumMarks, row.maxExternal]),
    passingMarks: allRows.map(row => row.passingMarks),
    studentMarks: allRows.map(row => row.studentMarks),
  }), [allRows])

  const sectionEligibleStudents = useMemo(() => {
    if (!assessment.sectionId || sectionStudentsLoadedFor !== String(assessment.sectionId)) return []
    return sectionStudents.map(assignment => {
      const assignedProfile = assignment.student
        ?? assignment.Student
        ?? assignment.studentProfile
        ?? assignment.profile
        ?? {}
      const assignedStudentId = assignment.studentId
        ?? assignment.StudentId
        ?? assignment.student_id
        ?? assignment.studentProfileId
        ?? assignment.StudentProfileId
        ?? assignedProfile.studentId
        ?? assignedProfile.StudentId
        ?? assignedProfile.student_id
        ?? assignedProfile.id
        ?? (assignment.assignmentId == null && assignment.AssignmentId == null
          ? assignment.id ?? assignment.Id
          : '')
        ?? ''
      const assignmentRegistration = assignment.registrationNumber
        ?? assignment.RegistrationNumber
        ?? assignment.studentCode
        ?? assignment.StudentCode
        ?? assignment.rollNumber
        ?? assignment.RollNumber
        ?? assignment.enrollmentNo
        ?? assignment.EnrollmentNo
        ?? assignedProfile.registrationNumber
        ?? assignedProfile.studentCode
        ?? assignedProfile.rollNumber
        ?? ''
      const student = students.find(item => {
        const profileId = item.studentId
          ?? item.StudentId
          ?? item.student_id
          ?? item.studentProfileId
          ?? item.id
        const profileRegistration = item.registrationNumber
          ?? item.application?.registrationNumber
          ?? item.application?.number
          ?? item.academic?.registrationNumber
          ?? item.academic?.rollNumber
          ?? item.studentCode
          ?? item.rollNumber
          ?? ''
        return (assignedStudentId && String(profileId) === String(assignedStudentId))
          || (assignmentRegistration && String(profileRegistration).trim().toLowerCase() === String(assignmentRegistration).trim().toLowerCase())
      }) || assignedProfile
      const studentId = student?.studentId
        ?? student?.StudentId
        ?? student?.student_id
        ?? student?.studentProfileId
        ?? student?.id
        ?? assignedStudentId
      const registrationNumber = student?.registrationNumber
        || student?.application?.registrationNumber
        || student?.application?.number
        || student?.academic?.registrationNumber
        || student?.academic?.rollNumber
        || student?.studentCode
        || student?.rollNumber
        || assignmentRegistration
        || assignment.studentCode
        || assignment.registrationNumber
        || ''
      const fullName = student?.fullName
        || student?.FullName
        || student?.personal?.fullName
        || student?.name
        || student?.studentName
        || assignment.StudentName
        || assignment.fullName
        || assignment.studentName
        || assignment.student_name
        || ''
      return {
        ...(student || {}),
        id: studentId,
        studentId,
        registrationNumber,
        fullName,
        name: fullName,
        studentName: fullName,
      }
    }).filter(student => student.studentId)
  }, [assessment.sectionId, sectionStudents, sectionStudentsLoadedFor, students])

  const formSelectOptions = useMemo(() => {
    const option = (value, label = value) => ({ value: String(value ?? ''), label: String(label ?? value ?? '') })
    const optionsFor = (items, nameKeys, codeKeys = [], idKeys = []) => items
      .map(item => {
        const name = entityLabel(item, nameKeys)
        const code = entityLabel(item, codeKeys)
        const id = entityLabel(item, idKeys)
        return name ? option(id || name, code ? `${name} (${code})` : name) : null
      })
      .filter(Boolean)
    const mergeOptions = (...lists) => {
      const byValue = new Map()
      lists.flat().forEach(item => {
        if (item?.value && !byValue.has(normalized(item.value))) byValue.set(normalized(item.value), item)
      })
      return [...byValue.values()]
    }
    const savedOptions = key => (savedAssessmentOptions[key] || [])
      .filter(Boolean)
      .map(value => option(value))

    const selectedCourse = academicCourses.find(item =>
      normalized(entityLabel(item, ['courseName', 'name', 'course', 'programName', 'title'])) === normalized(assessment.course)
      || (assessment.courseId && normalized(item.courseId ?? item.id) === normalized(assessment.courseId)),
    )
    const selectedBranch = branches.find(item =>
      normalized(entityLabel(item, ['branchName', 'name', 'branch', 'title'])) === normalized(assessment.branch)
      || (assessment.branchId && normalized(item.branchId ?? item.id) === normalized(assessment.branchId)),
    )
    const selectedSemester = semesters.find(item =>
      normalized(entityLabel(item, ['semesterName', 'name', 'semesterNumber', 'semester'])) === normalized(assessment.semester)
      || (assessment.semesterId && normalized(item.semesterId ?? item.id) === normalized(assessment.semesterId)),
    )
    const selectedYear = academicYears.find(item =>
      normalized(entityLabel(item, ['academicYearName', 'name', 'academicYear', 'yearName'])) === normalized(assessment.academicYear)
      || (assessment.academicYearId && normalized(item.academicYearId ?? item.id) === normalized(assessment.academicYearId)),
    )
    const inScope = (item, key, selected) => {
      if (!selected) return true
      const relatedId = item[`${key}Id`] ?? item[key]?.[`${key}Id`] ?? item[key]?.id
      return relatedId == null || String(relatedId) === String(selected.id ?? selected[`${key}Id`])
    }
    const scopedBranches = branches.filter(item => inScope(item, 'course', selectedCourse))
    const scopedSemesters = semesters.filter(item => inScope(item, 'course', selectedCourse) && inScope(item, 'branch', selectedBranch))
    const scopedSections = sections.filter(item =>
      (!ownMarksOnly || facultyAllocations.some(row => String(row.sectionId) === String(item.sectionId ?? item.id))) &&
      inScope(item, 'academicYear', selectedYear)
      && inScope(item, 'course', selectedCourse)
      && inScope(item, 'branch', selectedBranch)
      && inScope(item, 'semester', selectedSemester),
    )
    const studentRegistration = item =>
      item.registrationNumber || item.application?.registrationNumber || item.application?.number || item.academic?.registrationNumber || item.academic?.rollNumber || ''
    const studentName = item => item.fullName || item.personal?.fullName || item.name || item.studentName || ''
    const studentChoices = sectionEligibleStudents.length ? sectionEligibleStudents : students

    return {
      academicYear: mergeOptions(optionsFor(academicYears, ['academicYearName', 'name', 'academicYear', 'yearName']), savedOptions('academicYear')),
      course: mergeOptions(optionsFor(academicCourses, ['courseName', 'name', 'course', 'programName', 'title'], ['courseCode', 'code', 'CourseCode'], ['courseId', 'CourseId', 'id', 'Id']), savedOptions('course')),
      branch: mergeOptions(optionsFor(scopedBranches, ['branchName', 'name', 'branch', 'title'], ['branchCode', 'code', 'BranchCode'], ['branchId', 'BranchId', 'id', 'Id']), savedOptions('branch')),
      semester: mergeOptions(optionsFor(scopedSemesters, ['semesterName', 'name', 'semesterNumber', 'semester']), savedOptions('semester')),
      section: mergeOptions(optionsFor(scopedSections, ['sectionName', 'name', 'section', 'code']), savedOptions('section')),
      registrationNumber: mergeOptions(
        uniqueValues(studentChoices.map(studentRegistration)).map(value => {
          const student = studentChoices.find(item => normalized(studentRegistration(item)) === normalized(value))
          const name = studentName(student)
          return option(value, name ? `${value} (${name})` : value)
        }),
      ),
      studentName: mergeOptions(
        uniqueValues(studentChoices.map(studentName)).map(value => {
          const student = studentChoices.find(item => normalized(studentName(item)) === normalized(value))
          const registration = studentRegistration(student)
          return option(value, registration ? `${value} (${registration})` : value)
        }),
      ),
      subject: mergeOptions(optionsFor(eligibleSubjects, ['subjectName', 'name', 'subject'], ['subjectCode', 'code']), savedOptions('subject')),
      subjectCode: mergeOptions(optionsFor(eligibleSubjects, ['subjectCode', 'code'], [], ['subjectCode', 'code']), savedOptions('subjectCode')),
      facultyName: mergeOptions(optionsFor(facultyMembers, ['fullName', 'facultyName', 'name']), savedOptions('facultyName')),
      examType: (() => {
        const examOptions = currentExamsList
          .filter(exam => Number(exam.examId) > 0 &&
            inScope(exam, 'course', selectedCourse) && inScope(exam, 'branch', selectedBranch) &&
            inScope(exam, 'semester', selectedSemester) &&
            (!exam.sectionId || !assessment.sectionId || String(exam.sectionId) === String(assessment.sectionId)) &&
            (!exam.subjectId || (assessment.subjectId && String(exam.subjectId) === String(assessment.subjectId))) &&
            (!ownMarksOnly || facultyAllocations.some(row =>
              (!assessment.sectionId || String(row.sectionId) === String(assessment.sectionId)) &&
              ['branchId', 'semesterId', 'sectionId'].every(key => !exam[key] || !row[key] || String(exam[key]) === String(row[key])),
            )),
          )
          .map(exam => {
            const typeName = exam.examTypeName || exam.examType || 'Exam'
            const examName = exam.examName || exam.examCode || `Exam ${exam.examId}`
            const code = exam.examCode && normalized(exam.examCode) !== normalized(examName) ? ` (${exam.examCode})` : ''
            return option(exam.examId, `${typeName} — ${examName}${code}`)
          })
        const registeredTypes = uniqueValues([
          ...fieldOptions.examType,
          ...examTypesList.map(type => type.name || type.examTypeName || type.label),
          ...subjects.map(item => item.examType),
          ...savedAssessmentOptions.examType,
        ])
        const unconfiguredTypeOptions = registeredTypes
          .filter(typeName => !currentExamsList.some(exam =>
            sameExamType(exam.examTypeName || exam.examType, typeName)
            || normalized(exam.examTypeCode) === normalized(typeName)
            || normalized(exam.examCode) === normalized(typeName),
          ))
          .map(typeName => ({
            ...option(`unavailable:${typeName}`, `${typeName} — create an examination first`),
            disabled: true,
          }))
        return [...examOptions, ...unconfiguredTypeOptions]
      })(),
      assessmentType: uniqueValues([
        ...fieldOptions.assessmentType,
        ...subjects.map(item => item.assessmentType),
        ...savedAssessmentOptions.assessmentType,
        ...currentExamsList.flatMap(exam => {
          const directTypes = [exam.assessmentType, exam.assessmentTypeName, exam.defaultAssessmentType, exam.assessmentName]
            .map(type => typeof type === 'string' ? type : entityLabel(type, ['assessmentTypeName', 'typeName', 'name', 'label']))
          const nestedTypes = Array.isArray(exam.assessmentTypes)
            ? exam.assessmentTypes.map(type => typeof type === 'string' ? type : entityLabel(type, ['assessmentTypeName', 'typeName', 'name', 'label']))
            : []
          return [...directTypes, ...nestedTypes]
        }),
      ]).map(value => option(value)),
    }
  }, [academicYears, academicCourses, branches, semesters, sections, sectionEligibleStudents, eligibleSubjects, facultyMembers, subjects, assessment, savedAssessmentOptions, currentExamsList, examTypesList, ownMarksOnly, facultyAllocations])
  const selectedCourse = academicCourses.find(item =>
    normalized(entityLabel(item, ['courseName', 'name', 'course', 'programName', 'title'])) === normalized(assessment.course)
    || (assessment.courseId && normalized(item.courseId ?? item.id) === normalized(assessment.courseId)),
  )
  const selectedBranch = branches.find(item =>
    normalized(entityLabel(item, ['branchName', 'name', 'branch', 'title'])) === normalized(assessment.branch)
    || (assessment.branchId && normalized(item.branchId ?? item.id) === normalized(assessment.branchId)),
  )
  const selectedCourseCode = assessment.courseCode || entityLabel(
    selectedCourse,
    ['courseCode', 'code', 'CourseCode'],
  )
  const selectedBranchCode = assessment.branchCode || entityLabel(
    selectedBranch,
    ['branchCode', 'code', 'BranchCode'],
  )

  const studentAcademicFields = (student, current) => ({
    academicYear: student.academicYearName || student.academicYear || student.academic?.academicYearName || student.academic?.academicYear || current.academicYear,
    academicYearId: student.academicYearId || student.academic?.academicYearId || current.academicYearId,
    course: student.courseName || student.course || student.academic?.courseName || student.academic?.course || current.course,
    courseId: student.courseId || student.academic?.courseId || current.courseId,
    courseCode: student.courseCode || student.academic?.courseCode || current.courseCode,
    branch: student.branchName || student.branch || student.academic?.branchName || student.academic?.branch || current.branch,
    branchId: student.branchId || student.academic?.branchId || current.branchId,
    branchCode: student.branchCode || student.academic?.branchCode || current.branchCode,
    semester: student.semesterName || student.semester || student.academic?.semesterName || student.academic?.semester || current.semester,
    semesterId: student.semesterId || student.academic?.semesterId || current.semesterId,
    section: student.sectionName || student.section || student.academic?.sectionName || student.academic?.section || current.section,
    sectionId: student.sectionId || student.academic?.sectionId || current.sectionId,
  })

  const updateAssessment = (
    key,
    value
  ) => {
    if (modalError) setModalError('')
    if (fieldErrors[key]) {
      setFieldErrors(current => {
        const next = { ...current }
        delete next[key]
        return next
      })
    }

    const matchedYear = key === 'academicYear'
      ? academicYears.find(item => normalized(entityLabel(item, ['academicYearName', 'name', 'academicYear', 'yearName'])) === normalized(value))
      : null
    const matchedCourse = key === 'course'
      ? academicCourses.find(item =>
        normalized(item.courseId ?? item.CourseId ?? item.id ?? item.Id) === normalized(value)
        || normalized(entityLabel(item, ['courseName', 'name', 'course', 'programName', 'title'])) === normalized(value),
      )
      : null
    const matchedBranch = key === 'branch'
      ? branches.find(item =>
        normalized(item.branchId ?? item.BranchId ?? item.id ?? item.Id) === normalized(value)
        || normalized(entityLabel(item, ['branchName', 'name', 'branch', 'title'])) === normalized(value),
      )
      : null
    const matchedSemester = key === 'semester'
      ? semesters.find(item => normalized(entityLabel(item, ['semesterName', 'name', 'semesterNumber', 'semester'])) === normalized(value))
      : null
    const matchedSection = key === 'section'
      ? sections.find(item => normalized(entityLabel(item, ['sectionName', 'name', 'section', 'code'])) === normalized(value))
      : null
    const matchedSectionOption = key === 'section'
      ? (formSelectOptions.section || []).find(option => String(option.value) === String(value))
      : null
    const matchedSubject =
      key === 'subject'
        ? (eligibleSubjects.find(
          row =>
            normalized(
              row.subjectName ||
              row.name ||
              row.subject
            ) ===
            normalized(value)
        ) || subjects.find(
          row =>
            normalized(
              row.subjectName ||
              row.name ||
              row.subject
            ) ===
            normalized(value)
        ))
        : null

    const matchedSavedSubject =
      key === 'subject'
        ? allRows.find(row => {
          const sameSubject = normalized(
            row.subjectName || row.subject
          ) === normalized(value)
          const sameBranch =
            !assessment.branch ||
            normalized(row.branch) === normalized(assessment.branch)
          const sameSemester =
            !assessment.semester ||
            semesterNumber(row.semester) ===
              semesterNumber(assessment.semester)

          return sameSubject && sameBranch && sameSemester
        })
        : null

    const matchedSubjectByCode = key === 'subjectCode'
      ? (eligibleSubjects.find(s => normalized(s.subjectCode || s.code) === normalized(value))
         || subjects.find(s => normalized(s.subjectCode || s.code) === normalized(value)))
      : null

    const matchedExam = (key === 'examType' || key === 'examId')
      ? currentExamsList.find(e =>
          (key === 'examId' && String(e.examId) === String(value))
          || (key === 'examType' && (String(e.examId) === String(value) || normalized(e.examName) === normalized(value) || normalized(e.examTypeName) === normalized(value) || normalized(e.examCode) === normalized(value))),
        )
      : null

    const matchedStudent = [
      'registrationNumber',
      'studentName',
    ].includes(key)
      ? (sectionEligibleStudents.length ? sectionEligibleStudents : students).find(student =>
        normalized(
          key ===
            'registrationNumber'
            ? student.registrationNumber || student.application?.registrationNumber || student.application?.number || student.academic?.registrationNumber || student.academic?.rollNumber
            : student.fullName ||
            student.personal
              ?.fullName ||
            student.name ||
            student.studentName
        ) === normalized(value)
      )
      : null
    const matchedFaculty = key === 'facultyName'
      ? facultyMembers.find(item => normalized(entityLabel(item, ['fullName', 'facultyName', 'name'])) === normalized(value))
      : null

    if (!editingId && ['academicYear', 'course', 'branch', 'semester', 'section', 'subject', 'subjectCode', 'examType', 'examId'].includes(key)) {
      setExamSchedule({ examId: '', rows: [], error: '', scopeKey: '' })
      setRosterMarks({})
      setRosterErrors({})
      setCanRetrySave(false)
    }

    setAssessment(current => ({
      ...current,

      [key]: key === 'section' && matchedSectionOption
        ? matchedSectionOption.label
        : key === 'course' && matchedCourse
        ? entityLabel(matchedCourse, ['courseName', 'name', 'course', 'programName', 'title'])
        : key === 'branch' && matchedBranch
          ? entityLabel(matchedBranch, ['branchName', 'name', 'branch', 'title'])
          : value,

      ...(editingId ? {} : clearMarksAssessmentDependents(key)),

      ...(key === 'academicYear'
        ? {
          academicYearId: matchedYear?.academicYearId || matchedYear?.id || '',
          course: '',
          courseId: '',
          courseCode: '',
          branch: '',
          branchId: '',
          branchCode: '',
          semester: '',
          semesterId: '',
          section: '',
          sectionId: '',
          subject: '',
          subjectCode: '',
          subjectId: '',
          registrationNumber: '',
          studentName: '',
          studentId: '',
        }
        : {}),
      ...(key === 'course'
        ? {
          courseId: matchedCourse?.courseId || matchedCourse?.id || '',
          courseCode: matchedCourse?.courseCode || matchedCourse?.code || '',
          branch: '',
          branchId: '',
          branchCode: '',
          semester: '',
          semesterId: '',
          section: '',
          sectionId: '',
          subject: '',
          subjectCode: '',
          subjectId: '',
        }
        : {}),
      ...(key === 'branch'
        ? {
          branchId: matchedBranch?.branchId || matchedBranch?.id || '',
          branchCode: matchedBranch?.branchCode || matchedBranch?.code || '',
          section: '',
          sectionId: '',
          subject: '',
          subjectCode: '',
          subjectId: '',
        }
        : {}),
      ...(key === 'semester'
        ? {
          semesterId: matchedSemester?.semesterId || matchedSemester?.id || '',
          section: '',
          sectionId: '',
          subject: '',
          subjectCode: '',
          subjectId: '',
        }
        : {}),
      ...(key === 'section' && !editingId
        ? {
          sectionId: matchedSection?.sectionId || matchedSection?.id || '',
          registrationNumber: '',
          studentName: '',
          studentId: '',
        }
        : {}),
      ...(key === 'facultyName'
        ? { facultyId: matchedFaculty?.facultyId || matchedFaculty?.id || '' }
        : {}),

      ...(key === 'subject'
        ? {
          subjectCode:
            matchedSubject?.subjectCode ||
            matchedSubject?.code ||
            matchedSavedSubject?.subjectCode ||
            matchedSavedSubject?.code ||
            '',
          subjectId: matchedSubject?.subjectId || matchedSubject?.id || matchedSavedSubject?.subjectId || '',
        }
        : {}),

      ...(key === 'subjectCode' && matchedSubjectByCode
        ? {
          subject: matchedSubjectByCode.subjectName || matchedSubjectByCode.name || matchedSubjectByCode.subject || current.subject,
          subjectId: matchedSubjectByCode.subjectId || matchedSubjectByCode.id || current.subjectId,
          subjectCode: matchedSubjectByCode.subjectCode || matchedSubjectByCode.code || value,
        }
        : {}),

      ...(key === 'examType' && matchedExam
        ? {
          examId: String(matchedExam.examId),
          examType: matchedExam.examTypeName || matchedExam.examName || '',
          assessmentType: assessmentTypeForExam(matchedExam, current.assessmentType),
        }
        : key === 'examType'
          ? { examId: '', examType: '', assessmentType: '' }
          : {}),

      ...(key === 'examId' && matchedExam
        ? {
          examId: String(matchedExam.examId),
          examType: matchedExam.examTypeName || matchedExam.examName || current.examType,
          assessmentType: assessmentTypeForExam(matchedExam, current.assessmentType),
        }
        : key === 'examId'
          ? { examId: '', examType: '', assessmentType: '' }
          : {}),

      ...(key ===
        'registrationNumber' &&
        matchedStudent
        ? {
          studentName:
            matchedStudent.fullName ||
            matchedStudent.personal
              ?.fullName ||
            matchedStudent.name ||
            matchedStudent.studentName ||
            '',
          studentId: matchedStudent.studentId || matchedStudent.id || '',
          ...studentAcademicFields(matchedStudent, current),
        }
        : {}),

      ...(key === 'studentName' &&
        matchedStudent
        ? {
          registrationNumber:
            matchedStudent.registrationNumber ||
            matchedStudent.application
              ?.registrationNumber ||
            matchedStudent.application
              ?.number ||
            matchedStudent.academic
              ?.registrationNumber ||
            matchedStudent.academic
              ?.rollNumber ||
            '',
          studentId: matchedStudent.studentId || matchedStudent.id || '',
          ...studentAcademicFields(matchedStudent, current),
        }
        : {}),
      ...(key === 'section'
        ? {
          sectionId: sections.find(item =>
            normalized(item.sectionName || item.name || item.label) === normalized(value),
          )?.sectionId || sections.find(item =>
            normalized(item.sectionName || item.name || item.label) === normalized(value),
          )?.id || value || '',
        }
        : {}),

      ...(['branch', 'semester'].includes(
        key
      )
        ? {
          subject: '',
          subjectCode: '',
          subjectId: '',
        }
        : {}),
    }))
  }

  const examAuthorizationFor = reactImports_useCallback((examId, subjectId = assessment.subjectId) => ({
    exams: currentExamsList,
    examId,
    collegeId: selectedCollegeId,
    academicYearId: assessment.academicYearId || selectedAcademicYearId,
    courseId: assessment.courseId,
    courseName: assessment.course,
    branchId: assessment.branchId,
    branchName: assessment.branch,
    semesterId: assessment.semesterId,
    semesterName: assessment.semester,
    sectionId: assessment.sectionId,
    sectionName: assessment.section,
    subjectId,
    subjectName: assessment.subject || assessment.subjectName,
  }), [currentExamsList, selectedCollegeId, selectedAcademicYearId, assessment.academicYearId, assessment.courseId, assessment.course, assessment.branchId, assessment.branch, assessment.semesterId, assessment.semester, assessment.sectionId, assessment.section, assessment.subjectId, assessment.subject])
  const clearInvalidExamSelection = message => {
    setAssessment(current => ({ ...current, examId: '', examType: '', assessmentType: '', registrationNumber: '', studentName: '', studentId: '' }))
    setExamSchedule({ examId: '', rows: [], error: '', scopeKey: '' })
    setRosterMarks({})
    setRosterErrors({})
    setCanRetrySave(false)
    if (message) setModalError(message)
  }

  useEffect(() => {
    const authorizedExam = resolveAuthorizedMarksExam(currentExamsList, examAuthorizationFor(assessment.examId))
    if (!showAddForm || !authorizedExam || !selectedCollegeId) {
      setExamSchedule({ examId: '', rows: [], error: '', scopeKey: '' })
      return
    }
    let active = true
    const examId = String(authorizedExam.examId)
    listScopedRecords(`exams/${examId}/schedules`, { collegeId: selectedCollegeId })
      .then(rows => { if (active) setExamSchedule({ examId, rows, error: '', scopeKey: examScopeKey }) })
      .catch(error => { if (active) setExamSchedule({ examId, rows: [], error: error.message || 'Examination schedule could not be loaded.', scopeKey: examScopeKey }) })
    return () => { active = false }
  }, [showAddForm, assessment.examId, selectedCollegeId, examScopeKey, currentExamsList, examAuthorizationFor])

  const rosterScope = [examScopeKey, assessment.examId, assessment.subjectId, assessment.sectionId].join(':')
  const rosterValues = rosterMarks[rosterScope] || {}
  const currentSchedules = examSchedule.examId === String(assessment.examId) && examSchedule.scopeKey === examScopeKey ? examSchedule.rows : []
  const limits = scheduledMarks(currentSchedules, assessment)
  const scheduledMaximum = limits?.maximumMarks
  const displayedAssessment = { ...assessment, maximumMarks: scheduledMaximum ?? '', passingMarks: limits?.passingMarks ?? '' }
  const scheduleMessage = examSchedule.examId === String(assessment.examId) && examSchedule.scopeKey === examScopeKey
    ? examSchedule.error || 'Check the active subject schedule and marks in Examination Create for this section.'
    : 'Loading examination marks…'
  const hasAssignedAssessment = !ownMarksOnly || facultyAllocations.some(row =>
    String(row.sectionId) === String(assessment.sectionId) && String(row.subjectId) === String(assessment.subjectId),
  )
  const rosterReady = Boolean(hasAssignedAssessment && scheduledMaximum > 0 && assessment.sectionId &&
    !sectionStudentsLoading && !sectionStudentsError && sectionStudentsLoadedFor === String(assessment.sectionId))
  const rosterStudents = [...new Map(sectionEligibleStudents.filter(row => Number(row.studentId) > 0)
    .map(row => [String(row.studentId), row])).values()]
  const rosterSaved = new Map(draftRows.filter(row =>
    String(row.examId) === String(assessment.examId) &&
    String(row.subjectId) === String(assessment.subjectId),
  ).map(row => [String(row.studentId), row]))

  const rosterDrafts = rosterStudents.map(student => rosterSaved.get(String(student.studentId)))
  const canSubmitRoster = rosterReady && canEdit && rosterDrafts.length > 0 &&
    !Object.values(rosterValues).some(value => value !== '') &&
    rosterDrafts.every(row => row && ['DRAFT', 'REJECTED'].includes(row.workflowStatus) &&
      Number(row.maxMarks) === scheduledMaximum && row.marksObtained != null &&
      Number(row.marksObtained) >= 0 && Number(row.marksObtained) <= scheduledMaximum)

  const saveRosterDraft = async () => {
    if (!rosterReady || !canCreate || saveLock.current) return
    const entries = rosterStudents.filter(row => Object.hasOwn(rosterValues, row.studentId) && rosterValues[row.studentId] !== '')
    const errors = {}
    for (const student of entries) {
      const value = rosterValues[student.studentId]
      const saved = rosterSaved.get(String(student.studentId))
      if (saved && (!canEdit || !['DRAFT', 'REJECTED'].includes(saved.workflowStatus))) {
        errors[student.studentId] = 'This mark is locked.'
      } else if (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) > scheduledMaximum) {
        errors[student.studentId] = `Enter a number from 0 to ${scheduledMaximum}.`
      }
    }
    setRosterErrors({ ...errors })
    if (!entries.length || Object.keys(errors).length) return
    const authorizedExam = resolveAuthorizedMarksExam(currentExamsList, examAuthorizationFor(assessment.examId))
    if (!authorizedExam) {
      setModalError('Please select an examination returned for the current authorized college and academic year.')
      return
    }
    saveLock.current = true
    setSaving(true)
    try {
      const completed = []
      for (const student of entries) {
        const studentId = Number(student.studentId)
        const existing = rosterSaved.get(String(studentId))
        const payload = { marksObtained: Number(rosterValues[studentId]), maxMarks: scheduledMaximum, grade: null, remarks: null }
        try {
          if (existing) {
            await marksApi.update(existing.markId, { ...payload, grade: existing.grade ?? null, remarks: existing.remarks ?? null })
          } else {
            await createOrVerifyMark(marksApi, { ...payload, studentId, examId: Number(assessment.examId),
              subjectId: Number(assessment.subjectId), sectionId: Number(assessment.sectionId) }, pendingMarks.current, examAuthorizationFor(authorizedExam.examId))
          }
          completed.push(String(studentId))
        } catch (error) {
          const errorMessage = marksSaveErrorMessage(error)
          errors[studentId] = errorMessage
          if (String(error?.code || '').toUpperCase() === 'RECORD_OUTSIDE_SCOPE') {
            clearInvalidExamSelection(OUTSIDE_SCOPE_EXAM_MESSAGE)
            errors[studentId] = OUTSIDE_SCOPE_EXAM_MESSAGE
            break
          }
          if (Number(error?.status) >= 500) {
            setCanRetrySave(true)
            setModalError(errorMessage)
            break
          }
        }
      }
      setRosterErrors(errors)
      setRosterMarks(previous => ({ ...previous, [rosterScope]: Object.fromEntries(
        Object.entries(previous[rosterScope] || {}).filter(([id]) => !completed.includes(id)),
      ) }))
      if (completed.length) {
        showSuccess(`Saved ${completed.length} draft mark(s).`)
        await loadMarks()
      }
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  const submitAssessment = async event => {
    event.preventDefault()
    if (sectionEntry && !editingId) return saveRosterDraft()
    if (saveLock.current || !(editingId ? canEdit : canCreate)) return
    setModalError('')
    setCanRetrySave(false)
    setFieldErrors({})

    if (!selectedCollegeId || !selectedAcademicYearId) {
      setModalError('Select a working college and academic year before saving marks.')
      return
    }

    let student = sectionEligibleStudents.find(item =>
      (assessment.studentId && (String(item.studentId) === String(assessment.studentId) || String(item.id) === String(assessment.studentId)))
      || (assessment.registrationNumber && normalized(item.registrationNumber || item.application?.registrationNumber || item.academic?.registrationNumber) === normalized(assessment.registrationNumber))
      || (assessment.studentName && normalized(item.fullName || item.personal?.fullName || item.name || item.studentName) === normalized(assessment.studentName)),
    )
    let subject = subjects.find(item =>
      (assessment.subjectId && (String(item.subjectId) === String(assessment.subjectId) || String(item.id) === String(assessment.subjectId)))
      || (assessment.subjectCode && normalized(item.subjectCode || item.code) === normalized(assessment.subjectCode))
      || (assessment.subject && normalized(item.subjectName || item.name || item.subject) === normalized(assessment.subject || assessment.subjectName)),
    )
    const section = sections.find(item =>
      normalized(item.sectionName || item.name || item.label) === normalized(assessment.section),
    )
    const studentId = Number(assessment.studentId || student?.studentId || student?.id)
    const subjectId = Number(assessment.subjectId || subject?.subjectId || subject?.id)
    const sectionId = Number(assessment.sectionId || section?.sectionId || section?.id)
    if (Number.isSafeInteger(sectionId) && sectionId > 0) {
      if (sectionStudentsLoading || sectionStudentsLoadedFor !== String(sectionId)) {
        setModalError('Please wait while students assigned to the selected section are loaded.')
        return
      }
      if (sectionStudentsError) {
        setModalError('Unable to verify section assignments. Retry loading students before saving.')
        return
      }
    }
    if (!editingId && Number.isSafeInteger(studentId) && studentId > 0
      && Number.isSafeInteger(sectionId) && sectionId > 0
      && !sectionStudents.some(item =>
      String(item.studentId ?? item.student_id ?? item.student?.studentId ?? item.student?.id) === String(studentId),
    )) {
      setFieldErrors(current => ({ ...current, registrationNumber: true, studentName: true, section: true }))
      setModalError('Select a student assigned to the selected section. Change the section or update its student assignments.')
      formRef.current?.scrollTo({ top: 0 })
      return
    }

    const examAuthorization = examAuthorizationFor(assessment.examId, subjectId)
    const authorizedExam = resolveAuthorizedMarksExam(currentExamsList, examAuthorization)
    const examId = Number(authorizedExam?.examId)

    if (!editingId && !hasAssignedAssessment) {
      setModalError('Select a subject and section assigned to your faculty account.')
      return
    }

    const marksObtained = Number(assessment.studentMarks)
    const maxMarks = scheduledMaximum

    const errors = {}
    const errorMessages = []

    if (!authorizedExam || !Number.isSafeInteger(examId) || examId <= 0) {
      errors.examType = true
      errorMessages.push('Please select an examination returned for the current authorized college, academic year and academic selections.')
    }
    if (!editingId && (!Number.isSafeInteger(studentId) || studentId <= 0)) {
      errors.registrationNumber = true
      errors.studentName = true
      errorMessages.push('Please select a valid Student.')
    }
    if (!editingId && (!Number.isSafeInteger(subjectId) || subjectId <= 0)) {
      errors.subject = true
      errors.subjectCode = true
      errorMessages.push('Please select a valid Subject.')
    }
    if (assessment.studentMarks === '' || !Number.isFinite(marksObtained) || marksObtained < 0) {
      errors.studentMarks = true
      errorMessages.push('Enter valid Student Marks (non-negative number).')
    }
    if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
      errors.maximumMarks = true
      if (authorizedExam) errorMessages.push(subjectId ? scheduleMessage : 'Select a scheduled subject.')
    } else if (Number.isFinite(marksObtained) && marksObtained > maxMarks) {
      errors.studentMarks = true
      errorMessages.push(`Student Marks (${marksObtained}) cannot exceed Maximum Marks (${maxMarks}).`)
    }

    if (errorMessages.length > 0) {
      setFieldErrors(errors)
      setModalError(errorMessages.join(' '))
      if (formRef.current) {
        formRef.current.scrollTop = 0
      }
      return
    }

    saveLock.current = true; setSaving(true)
    try {
      const payload = {
        marksObtained,
        maxMarks,
        grade: assessment.grade?.trim() || null,
        remarks: assessment.remarks || null,
      }
      const saved = editingId
        ? await marksApi.update(editingId, payload)
        : await createOrVerifyMark(marksApi, {
          examId,
          studentId,
          subjectId,
          sectionId: Number.isSafeInteger(sectionId) && sectionId > 0 ? sectionId : null,
          ...payload,
        }, pendingMarks.current, examAuthorization)
      const record = toEntryRow(saved)
      setHandoff({ row: record, submitted: false })
      setDraftRows(current => editingId
        ? current.map(row => row.id === editingId ? record : row)
        : [record, ...current])
      showSuccess(editingId ? 'Marks updated successfully.' : 'Marks entered successfully.')
      setShowAddForm(false)
      setEditingId('')
      setAssessment(createAssessmentDraft())
      setPage(1)
      await loadMarks()
    } catch (error) {
      const errorMsg = marksSaveErrorMessage(error)
      if (String(error?.code || error?.response?.data?.code || '').toUpperCase() === 'RECORD_OUTSIDE_SCOPE') {
        clearInvalidExamSelection(OUTSIDE_SCOPE_EXAM_MESSAGE)
      } else {
        setModalError(errorMsg)
        setCanRetrySave(Number(error?.status ?? error?.response?.status) >= 500)
      }
      showError(error)
      if (formRef.current) {
        formRef.current.scrollTop = 0
      }
    } finally {
      saveLock.current = false; setSaving(false)
    }
  }

  const editAssessment = async row => {
    if (!canEdit) return
    if (!['DRAFT', 'REJECTED'].includes(String(row.workflowStatus || '').toUpperCase())) {
      showError('Only draft or rejected marks can be edited.')
      return
    }
    try {
      const detail = await marksApi.get(row.markId || row.id)
      const record = { ...row, ...toEntryRow(detail) }
      Object.assign(record, markAcademicFields(record, recordExams.get(String(record.examId)), recordAcademicLookups))
      let schedule = null
      try {
        const scheduleResponse = await listScopedRecords(`exams/${record.examId}/schedules`, {
          collegeId: selectedCollegeId,
        })
        const schedules = Array.isArray(scheduleResponse)
          ? scheduleResponse
          : scheduleResponse?.items || scheduleResponse?.data || []
        schedule = schedules.find(item =>
          String(item.examId ?? item.examinationId) === String(record.examId)
          && String(item.subjectId) === String(record.subjectId)
          && (!record.sectionId || !item.sectionId || String(item.sectionId) === String(record.sectionId))
        ) || schedules[0] || null
      } catch {
        // The marks record remains usable when the optional schedule lookup is unavailable.
      }
      const studentProfile = students.find(student => String(
        student.studentId ?? student.StudentId ?? student.student_id ?? student.id
      ) === String(record.studentId))
        || sectionEligibleStudents.find(student => String(student.studentId ?? student.id) === String(record.studentId))
      const matchedExam = currentExamsList.find(exam => String(exam.examId) === String(record.examId))
      const studentRegistration = studentProfile?.registrationNumber
        || studentProfile?.studentCode
        || studentProfile?.rollNumber
        || studentProfile?.academic?.registrationNumber
        || studentProfile?.academic?.rollNumber
        || record.studentCode
        || ''
      const facultyAllocation = facultyAllocations.find(item => {
        const allocationSubjectId = item.subjectId ?? item.SubjectId ?? item.subject?.subjectId ?? item.subject?.id
        const allocationSubjectName = item.subjectName ?? item.SubjectName ?? item.subject?.subjectName ?? item.subject?.name
        const sameSubject = (record.subjectId && String(allocationSubjectId) === String(record.subjectId))
          || (allocationSubjectName && normalized(allocationSubjectName) === normalized(record.subjectName || record.subject))
        const allocationSectionId = item.sectionId ?? item.SectionId ?? item.section?.sectionId ?? item.section?.id
        return sameSubject && (!record.sectionId || String(allocationSectionId) === String(record.sectionId))
      }) || facultyMembers.find(item =>
        String(item.subjectId ?? item.subject?.subjectId ?? '') === String(record.subjectId)
        && (!record.sectionId || String(item.sectionId ?? item.section?.sectionId ?? '') === String(record.sectionId))
      )
      const resolvedSection = sections.find(section =>
        String(section.sectionId ?? section.id ?? '') === String(record.sectionId)
        || String(section.sectionId ?? section.id ?? '') === String(schedule?.sectionId)
        || normalized(entityLabel(section, ['sectionName', 'name', 'section', 'code'])) === normalized(record.sectionName || schedule?.sectionName || row.section)
      )
      const resolvedSectionId = record.sectionId || studentProfile?.sectionId || facultyAllocation?.sectionId || facultyAllocation?.SectionId || facultyAllocation?.section?.sectionId || facultyAllocation?.section?.id || resolvedSection?.sectionId || resolvedSection?.id || schedule?.sectionId || ''
      setEditingId(row.id)
      setModalError('')
      setFieldErrors({})
      setAssessment({
        ...initialAssessment,
        ...record,
        examId: String(record.examId || ''),
        studentId: record.studentId,
        subjectId: record.subjectId,
        sectionId: resolvedSectionId || schedule?.sectionId || '',
        registrationNumber: studentRegistration,
        studentName: record.studentName || studentProfile?.fullName || studentProfile?.name || '',
        section: record.sectionName || schedule?.sectionName || studentProfile?.sectionName || studentProfile?.section || row.section || resolvedSection?.sectionName || resolvedSection?.name || facultyAllocation?.sectionName || facultyAllocation?.section?.name || '',
        sectionId: resolvedSectionId,
        facultyName: record.facultyName || row.facultyName || facultyAllocation?.fullName || facultyAllocation?.facultyName || facultyAllocation?.name || '',
        examType: record.examName || row.examType || matchedExam?.examName || matchedExam?.examTypeName || '',
        assessmentType: record.assessmentType || assessmentTypeForExam(matchedExam, 'Internal'),
        examDate: (() => {
          const value = record.examDate || schedule?.examDate || schedule?.date || row.examDate || matchedExam?.examDate || matchedExam?.startDate || ''
          return value ? `${String(value).slice(0, 10)}T${String(value).includes('T') ? String(value).slice(11, 16) : '00:00'}` : ''
        })(),
        passingMarks: record.passingMarks ?? row.passingMarks ?? matchedExam?.passingMarks ?? '',
        subject:
          record.subject ||
          record.subjectName ||
          '',
        subjectCode: record.subjectCode || '',
        maximumMarks: record.maxMarks ?? record.maximumMarks ?? '',
        studentMarks: record.marksObtained ?? record.studentMarks ?? '',
        ...studentAcademicFields(studentProfile || record, record),
      })
      setActiveSuggestion('')
      setShowAddForm(true)
    } catch (error) {
      showError(error)
    }
  }

  const deleteAssessment = row => {
    showError(`Marks record ${row.markId || row.id} cannot be removed because the backend does not expose a marks DELETE endpoint.`)
  }

  const submitMark = async selection => {
    if (!canEdit) return
    const rows = Array.isArray(selection) ? selection : [selection]
    if (rows.some(row => !['DRAFT', 'REJECTED'].includes(String(row.workflowStatus || '').toUpperCase()))) {
      showError('Only draft or rejected marks can be submitted for approval.')
      return
    }
    const markId = String(rows[0].markId || rows[0].id)
    if (submissionLock.current) return
    submissionLock.current = true
    setSubmittingMarkId(markId)
    try {
      const payload = marksWorkflowPayload('submit', rows)
      const result = await marksApi.workflow('submit', payload)
      if (Number(result?.processedCount) !== rows.length || Number(result?.rejectedCount || 0) > 0) {
        await loadMarks()
        throw new Error('The server did not confirm every mark. Review the saved statuses before retrying.')
      }
      setHandoff({ row: rows[0], submitted: true })
      showSuccess('Marks submitted for approval.')
      await loadMarks()
    } catch (error) {
      showError(error)
    } finally {
      submissionLock.current = false
      setSubmittingMarkId('')
      setSubmission(null)
    }
  }

  return (
    <DashboardLayout>
      <section className="marks-management-marks-entry">
        <MarksWorkspaceHeader records={draftRows} unavailable={loading || Boolean(loadError)} publishedKeys={publication.keys} />
        {canUpload && showBulkUpload && <BulkMarksUpload pendingImports={pendingImports} onClose={() => setShowBulkUpload(false)} onImported={loadMarks} />}
        {submission && <NativeMarksDialog title="Submit for Approval" onClose={() => setSubmission(null)}
          busy={Boolean(submittingMarkId)} showExport={false} maxWidth="460px"
          footerContent={<>
            <button type="button" className="erp-btn erp-btn--secondary" disabled={Boolean(submittingMarkId)} onClick={() => setSubmission(null)}>Cancel</button>
            <button type="button" className="erp-btn erp-btn--primary" disabled={Boolean(submittingMarkId)} onClick={() => submitMark(submission)}>
              {submittingMarkId ? 'Submitting…' : 'Submit for Approval'}
            </button>
          </>}>
          <p>{Array.isArray(submission) ? 'Submit ' + submission.length + ' saved marks for approval?' : 'Submit saved marks for ' + (submission.studentName || submission.studentCode) + ' in ' + (submission.subjectName || submission.subject) + '?'}</p>
        </NativeMarksDialog>}

        <MarksModuleNav />
        {handoff && <div className="erp-card marks-workflow-handoff" role="status">
          <span>{handoff.submitted ? 'Marks submitted. Review them in Marks Approval.' : 'Marks saved as a draft. Submit for approval to continue to Results.'}</span>
          {handoff.submitted ? (
            <react_router_domImports_Link className="erp-btn erp-btn--secondary" to={marksHandoffPath('/marks-management/marks-approval', handoff.row.examId) || '/marks-management/marks-approval'}>
              Open Marks Approval
            </react_router_domImports_Link>
          ) : canEdit && ['DRAFT', 'REJECTED'].includes(String(handoff.row.workflowStatus || '').toUpperCase()) && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={Boolean(submittingMarkId)} onClick={() => setSubmission(handoff.row)}>
              {submittingMarkId ? 'Submitting…' : 'Submit saved marks'}
            </button>
          )}
        </div>}
        <article className="erp-card marks-entry-card">
          <header className="erp-card-header marks-entry-card__header">
            <div>
              <h2 className="erp-card-title">
                Marks Records
              </h2>
            </div>
          </header>
          {loadError && <div className="marks-approval-error" role="alert"><span>{loadError}</span><button type="button" className="erp-btn erp-btn--secondary" onClick={loadMarks} disabled={loading}>Retry</button></div>}
          {loading && <p className="marks-approval-loading" role="status">Loading marks from the server…</p>}
          {selectedCollegeId && selectedAcademicYearId && currentExamDirectoryStatus === 'ready' && currentExamsList.length === 0 &&
            <p className="marks-publication-note">No examinations configured. <react_router_domImports_Link to="/examination-setup">Open Exam Management</react_router_domImports_Link></p>}
          {allocationError && <p className="marks-publication-note" role="alert">{allocationError}</p>}
          {currentExamDirectoryStatus === 'error' && <p className="marks-publication-note" role="alert">Examinations could not be loaded.</p>}

          <FilterPanel
            active={hasFilters}
            onClear={clearFilters}
            className="marks-entry-filters"
            appliedFilters={appliedFilterLabels}
            actions={
              <div className="marks-entry-card__actions">
                {canUpload && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setShowBulkUpload(true)}><UploadMarksIcon aria-hidden="true" /> Upload Marks</button>}
                {canUpload && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => downloadMarksTemplate()}>Download Template</button>}
                {canExport && <ExportMenu
                  rows={filtered}
                  columns={columns}
                  title="Marks Entry Records"
                  filename="marks-entry-records"
                  scope="All matching marks"
                  allowEmpty
                  printLabel="Save as PDF"
                />}
                <button hidden={!canCreate}
                  type="button"
                  className="erp-btn erp-btn--primary"
                  onClick={() => {
                    if (!canCreate) return
                    setEditingId('')
                    setSectionEntry(false)
                    setRosterErrors({})
                    setAssessment(createAssessmentDraft())
                    setModalError('')
                    setFieldErrors({})
                    setShowAddForm(true)
                  }}
                >
                  <FiPlus />
                  Add Marks
                </button>
              </div>
            }
          >
            <div className="marks-entry-search-wrap">
              <label className="marks-entry-search">
                <FiSearch aria-hidden="true" />

                <input
                  aria-label="Search marks records"
                  placeholder="Search student, reg number, subject, exam or class"
                  value={query}
                  onChange={event => {
                    setQuery(
                      event.target.value
                    )
                    setPage(1)
                  }}
                />
              </label>
            </div>

            {[
              [
                'academicYear',
                'Academic Year',
                'All academic years',
              ],
              [
                'course',
                'Course',
                'All courses',
              ],
              [
                'branch',
                'Branch',
                'All branches',
              ],
              [
                'semester',
                'Semester',
                'All semesters',
              ],
              [
                'section',
                'Section',
                'All sections',
              ],
              [
                'subject',
                'Subject',
                'All subjects',
              ],
              [
                'examType',
                'Exam Type',
                'All exam types',
              ],
              [
                'assessmentType',
                'Assessment Type',
                'All assessment types',
              ],
              [
                'workflowStatus',
                'Approval Status',
                'All approval statuses',
              ],
              [
                'marksState',
                'Marks Entry',
                'All marks states',
              ],
            ].map(
              ([
                key,
                label,
                placeholder,
              ]) => (
                <label
                  className="marks-entry-filter"
                  key={key}
                >
                  <span>{label}</span>

                  <ProjectSelect
                    aria-label={`Filter by ${label}`}
                    value={filters[key]}
                    onChange={event =>
                      setFilter(
                        key,
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      {placeholder}
                    </option>

                    {filterOptions[key].map(
                      value => (
                        <option
                          key={value}
                          value={value}
                        >
                          {value}
                        </option>
                      )
                    )}
                  </ProjectSelect>
                </label>
              )
            )}
          </FilterPanel>

          {showAddForm && <NativeMarksDialog title={editingId ? 'Edit Marks Assessment' : 'Add Marks Assessment'} subtitle="Student assessment, academic mapping and marks" onClose={() => { setShowAddForm(false); setEditingId(''); setModalError(''); setFieldErrors({}) }} busy={saving} showExport={false} maxWidth="920px" bodyRef={formRef} className="marks-assessment-dialog" footerContent={<>
                    {sectionEntry && !editingId && <button type="button" className="erp-btn erp-btn--secondary"
                      disabled={saving || !canSubmitRoster} onClick={() => setSubmission(rosterDrafts)}>Submit Section Marks</button>}
                    <button
                      type="submit" form="marks-assessment-form"
                      className="erp-btn erp-btn--primary"
                      disabled={saving || (sectionEntry && !editingId && (!rosterReady || !Object.values(rosterValues).some(value => value !== '')))}
                    >
                      {saving ? 'Saving…' : sectionEntry && !editingId ? 'Save Drafts' : editingId
                        ? 'Save Changes'
                        : 'Confirm'}
                    </button>
                  </>}><form id="marks-assessment-form" className="marks-entry-form" noValidate onSubmit={submitAssessment}>
                  {modalError && (
                    <div className="marks-modal-error-banner" role="alert">
                      <FiAlertCircle className="marks-modal-error-icon" />
                      <span>{modalError}</span>
                      {canRetrySave && <button type="button" className="erp-btn erp-btn--secondary" disabled={saving} onClick={() => formRef.current?.querySelector('form#marks-assessment-form')?.requestSubmit()}>Retry save</button>}
                    </div>
                  )}
                  {currentExamDirectoryStatus === 'loading' && <p className="marks-section-student-message" role="status">Loading examinations for the selected college and academic yearâ€¦</p>}
                  {currentExamDirectoryStatus === 'ready' && currentExamsList.length === 0 && <p className="marks-section-student-message" role="status">No examinations are configured for this college and academic year. Create an examination before entering marks.</p>}
                  {currentExamDirectoryStatus === 'error' && <p className="marks-section-student-message marks-section-student-message--error" role="alert">Examinations could not be loaded. <button type="button" onClick={() => setExamDirectoryRetry(value => value + 1)}>Retry examination list</button></p>}
                  {sectionStudentsError && (
                    <div className="marks-section-student-message marks-section-student-message--error" role="alert">
                      <FiAlertCircle aria-hidden="true" />
                      <span>Could not load students assigned to this section: {sectionStudentsError}</span>
                      <button type="button" onClick={() => setSectionStudentsRetry(value => value + 1)}>
                        Retry
                      </button>
                    </div>
                  )}
                  {assessment.sectionId && (sectionStudentsLoading || sectionStudentsLoadedFor !== String(assessment.sectionId)) && !sectionStudentsError && (
                    <p className="marks-section-student-message" role="status">Loading students assigned to the selected section…</p>
                  )}
                  {assessment.sectionId && sectionStudentsLoadedFor === String(assessment.sectionId) && sectionStudents.length === 0 && !sectionStudentsError && (
                    <p className="marks-section-student-message" role="status">No students are assigned to this section. Assign students in Section Management before entering marks.</p>
                  )}

                  {(!sectionEntry || editingId) && assessment.examId && assessment.subjectId && !limits && (
                    <p className="marks-section-student-message" role="status">{scheduleMessage}</p>
                  )}
                  {!editingId && <label className="marks-entry-section-toggle">
                    <input type="checkbox" checked={sectionEntry} disabled={saving} onChange={event => { setSectionEntry(event.target.checked); setRosterErrors({}); setModalError('') }} />
                    Enter marks for a section
                  </label>}
                  <div className="marks-entry-form__body" data-without-live-preview="true">
                    <div className="marks-entry-form__grid">
                      {[
                        [
                          'academicYear',
                          'Academic Year',
                        ],
                        [
                          'course',
                          'Course',
                        ],
                        [
                          'courseCode',
                          'Course Code',
                        ],
                        [
                          'branch',
                          'Branch',
                        ],
                        [
                          'branchCode',
                          'Branch Code',
                        ],
                        [
                          'semester',
                          'Semester',
                        ],
                        [
                          'subject',
                          'Subject',
                        ],
                        [
                          'subjectCode',
                          'Subject Code',
                        ],
                        [
                          'section',
                          'Section',
                        ],
                        [
                          'registrationNumber',
                          'Registration Number',
                        ],
                        [
                          'studentName',
                          'Student Name',
                        ],
                        [
                          'facultyName',
                          'Faculty Name',
                        ],
                        [
                          'examType',
                          'Exam Type',
                        ],
                        [
                          'assessmentType',
                          'Assessment Type',
                        ],
                        [
                          'examDate',
                          'Exam Date',
                        ],
                        [
                          'maximumMarks',
                          'Maximum Marks',
                        ],
                        [
                          'passingMarks',
                          'Passing Marks',
                        ],
                        [
                          'studentMarks',
                          'Student Marks',
                        ],
                        [
                          'examStatus',
                          'Exam Status',
                        ],
                        [
                          'percentage',
                          'Percentage',
                        ],
                      ].filter(([key]) => !sectionEntry || editingId || ['academicYear', 'course', 'branch', 'semester', 'section', 'examType', 'subject'].includes(key)).map(
                        ([key, label]) => {
                          const suggestions =
                            uniqueValues([
                              ...(fieldOptions[
                                key
                              ] || []),
                              ...(suggestionOptions[
                                key
                              ] || []),
                              ...(savedAssessmentOptions[
                                key
                              ] || []),
                            ])

                          const matches =
                            suggestions.filter(
                              value =>
                                !assessment[
                                key
                                ] ||
                                normalized(
                                  value
                                ).includes(
                                  normalized(
                                    assessment[
                                    key
                                    ]
                                  )
                                )
                            )

                          const summary = getMarksSummary(displayedAssessment)

                          const isDerived =
                            key === 'maximumMarks' || key === 'passingMarks' ||
                            key ===
                            'examStatus' ||
                            key ===
                            'percentage' ||
                            key ===
                            'courseCode' ||
                            key ===
                            'branchCode'
                          const isSelect = selectFields.has(key)

                          const fieldValue =
                            key ===
                              'examStatus'
                              ? summary.examStatus
                              : key ===
                                'percentage'
                                ? summary.percentage
                                : key === 'courseCode'
                                  ? selectedCourseCode || ''
                                  : key === 'branchCode'
                                    ? selectedBranchCode || ''
                                  : displayedAssessment[
                                key
                                ]

                          const requiredFields = new Set([
                            'academicYear',
                            'course',
                            'branch',
                            'semester',
                            'registrationNumber',
                            'studentName',
                            'subject',
                            'subjectCode',
                            'examType',
                            'maximumMarks',
                            'studentMarks',
                          ])
                          const isRequired = requiredFields.has(key)
                          const hasError = Boolean(fieldErrors[key])

                          return (
                            <label
                              className={`marks-entry-form__field${hasError ? ' has-error' : ''}`}
                              key={key}
                            >
                              <span>
                                {label}
                                {isRequired && <span className="marks-required-indicator" aria-hidden="true">*</span>}
                              </span>

                              <div
                                className={`marks-entry-input-combo${key ===
                                    'examDate'
                                    ? ' marks-entry-input-combo--datetime'
                                    : ''
                                  }${hasError ? ' has-error' : ''}`}
                              >
                                {key === 'examStatus' ? (
                                  <output
                                    className="marks-entry-status-value"
                                    data-status={summary.examStatus.toLowerCase() || (summary.hasInvalidValues ? 'invalid' : 'pending')}
                                    aria-live="polite"
                                  >
                                    {summary.examStatusMessage}
                                  </output>
                                ) : isSelect ? (
                                  <ProjectSelect
                                    aria-label={label}
                                    value={
                                      key === 'section'
                                        ? assessment.section || ''
                                        : key === 'course'
                                        ? assessment.courseId || selectedCourse?.courseId || selectedCourse?.id || fieldValue || ''
                                        : key === 'branch'
                                          ? assessment.branchId || selectedBranch?.branchId || selectedBranch?.id || fieldValue || ''
                                          : key === 'examType'
                                            ? currentExamsList.find(exam => String(exam.examId) === String(assessment.examId))?.examId || assessment.examId || ''
                                          : fieldValue ?? ''
                                    }
                                    onChange={event => updateAssessment(key, event.target.value)}
                                    disabled={['registrationNumber', 'studentName'].includes(key) && (
                                      students.length === 0
                                    )}
                                  >
                                    <option value="">
                                      {['registrationNumber', 'studentName'].includes(key)
                                        ? !assessment.sectionId
                                          ? 'Select a section first'
                                          : sectionStudentsLoading || sectionStudentsLoadedFor !== String(assessment.sectionId)
                                            ? 'Loading assigned students…'
                                            : sectionStudentsError
                                              ? 'Retry loading students'
                                              : sectionEligibleStudents.length === 0
                                                ? 'No students assigned'
                                                : `Select ${label.toLowerCase()}`
                                        : `Select ${label.toLowerCase()}`}
                                    </option>
                                    {key === 'section' && assessment.section && !(formSelectOptions[key] || []).some(option => String(option.label) === String(assessment.section)) && (
                                      <option value={assessment.section || String(assessment.sectionId)}>{assessment.section || 'Saved section'}</option>
                                    )}
                                    {key === 'examType' && assessment.examId && !(formSelectOptions[key] || []).some(option => String(option.value) === String(assessment.examId)) && (
                                      <option value={assessment.examId}>{assessment.examType || 'Saved examination'}</option>
                                    )}
                                    {(formSelectOptions[key] || []).map(option => (
                                      <option key={`${key}-${option.value}`} value={option.value} label={option.label} disabled={option.disabled}>
                                        {option.label}
                                      </option>
                                    ))}
                                  </ProjectSelect>
                                ) : (
                                  <input
                                    type={
                                      [
                                        'examId',
                                        'maximumMarks',
                                        'passingMarks',
                                        'studentMarks',
                                      ].includes(
                                        key
                                      )
                                        ? 'number'
                                        : key ===
                                          'examDate'
                                          ? 'datetime-local'
                                          : 'text'
                                    }
                                    value={
                                      fieldValue ??
                                      ''
                                    }
                                    min={
                                      key ===
                                        'maximumMarks'
                                        ? 1
                                        : [
                                          'passingMarks',
                                          'studentMarks',
                                        ].includes(
                                          key
                                        )
                                          ? 0
                                          : undefined
                                    }
                                    max={
                                      key ===
                                        'passingMarks' ||
                                        key ===
                                        'studentMarks'
                                        ? scheduledMaximum ||
                                        undefined
                                        : undefined
                                    }
                                    step={
                                      [
                                        'examId',
                                        'maximumMarks',
                                        'passingMarks',
                                        'studentMarks',
                                      ].includes(
                                        key
                                      )
                                        ? 'any'
                                        : undefined
                                    }
                                    readOnly={
                                      isDerived
                                    }
                                    autoComplete="off"
                                    role={
                                      isDerived
                                        ? undefined
                                        : 'combobox'
                                    }
                                    aria-autocomplete={
                                      isDerived
                                        ? undefined
                                        : 'list'
                                    }
                                    aria-expanded={
                                      !isDerived &&
                                      activeSuggestion ===
                                      key &&
                                      matches.length >
                                      0
                                    }
                                    onFocus={() =>
                                      !isDerived &&
                                      setActiveSuggestion(
                                        key
                                      )
                                    }
                                    onClick={() =>
                                      !isDerived &&
                                      setActiveSuggestion(
                                        key
                                      )
                                    }
                                    onBlur={() =>
                                      window.setTimeout(
                                        () =>
                                          setActiveSuggestion(
                                            current =>
                                              current ===
                                                key
                                                ? ''
                                                : current
                                          ),
                                        120
                                      )
                                    }
                                    onChange={event => {
                                      updateAssessment(
                                        key,
                                        event.target
                                          .value
                                      )
                                      setActiveSuggestion(
                                        key
                                      )
                                    }}
                                  />
                                )}

                                {!isSelect && !isDerived &&
                                  activeSuggestion ===
                                  key &&
                                  matches.length >
                                  0 && (
                                    <div
                                      className="marks-entry-suggestions"
                                      role="listbox"
                                    >
                                      {matches.map(
                                        value => (
                                          <button
                                            type="button"
                                            role="option"
                                            key={value}
                                            onMouseDown={event =>
                                              event.preventDefault()
                                            }
                                            onClick={() => {
                                              updateAssessment(
                                                key,
                                                String(
                                                  value
                                                )
                                              )
                                              setActiveSuggestion(
                                                ''
                                              )
                                            }}
                                          >
                                            {value}
                                          </button>
                                        )
                                      )}
                                    </div>
                                  )}
                              </div>
                            </label>
                          )
                        }
                      )}
                    </div>

                    {sectionEntry && !editingId && (
                      <section className="marks-section-roster">
                        {rosterReady ? (
                          <>
                            {canUpload && assessment.subjectCode && rosterStudents.length > 0 && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => downloadMarksTemplate(rosterStudents.filter(student => student.registrationNumber).map(student => [
                              assessment.examId, assessment.sectionId, student.registrationNumber, assessment.subjectCode, '', scheduledMaximum, '', '',
                            ]))}>Download Section Template</button>}
                          <div className="erp-table-responsive">
                            <table className="erp-table">
                              <thead><tr><th>Roll number</th><th>Student</th><th>Marks / {scheduledMaximum}</th><th>Percentage</th><th>Status</th></tr></thead>
                              <tbody>{rosterStudents.map(student => {
                                const id = String(student.studentId)
                                const saved = rosterSaved.get(id)
                                const error = rosterErrors[id]
                                const locked = saved && (!canEdit || !['DRAFT', 'REJECTED'].includes(saved.workflowStatus))
                                return <tr key={id}>
                                  <td>{student.registrationNumber || '—'}</td><td>{student.fullName || '—'}</td>
                                  <td><input className="erp-input" inputMode="decimal" aria-label={`Marks for ${student.fullName || id}`}
                                    disabled={saving || locked} aria-invalid={Boolean(error)} aria-describedby={error ? `roster-error-${id}` : undefined}
                                    value={rosterValues[id] ?? saved?.marksObtained ?? ''}
                                    onChange={event => {
                                      const value = event.target.value
                                      setRosterMarks(previous => ({ ...previous, [rosterScope]: { ...previous[rosterScope], [id]: value } }))
                                      setRosterErrors(previous => ({ ...previous, [id]: undefined }))
                                    }} />
                                    {error && <small id={`roster-error-${id}`} role="alert">{error}</small>}
                                  </td>
                                  <td>{(rosterValues[id] ?? saved?.marksObtained) !== '' && Number.isFinite(Number(rosterValues[id] ?? saved?.marksObtained)) && !error
                                    ? (Number(rosterValues[id] ?? saved.marksObtained) * 100 / scheduledMaximum).toFixed(1) + '%' : '—'}</td>
                                  <td>{saved ? <StatusBadgeImports_default value={saved.workflowStatus} /> : '—'}</td>
                                </tr>
                              })}{!rosterStudents.length && <tr><td colSpan={5}>No students found for the selected academic context.</td></tr>}</tbody>
                            </table>
                          </div>
                          </>
                        ) : <p role="status">{examSchedule.examId === String(assessment.examId) && examSchedule.scopeKey === examScopeKey && examSchedule.error
                          ? examSchedule.error : 'Select a section, examination and scheduled subject with a configured maximum.'}</p>}
                      </section>
                    )}
                  </div>

                </form></NativeMarksDialog>}

          <div className="marks-entry-table-toolbar" aria-label="Marks record view options">
            <div className="marks-entry-table-toolbar__summary" role="status" aria-live="polite">
              <strong>{filtered.length.toLocaleString()}</strong>
              <span>{filtered.length === 1 ? 'matching record' : 'matching records'}</span>
              <i aria-hidden="true" />
              <span><strong>{enteredMarksCount.toLocaleString()}</strong> marks entered</span>
              <span><strong>{(filtered.length - enteredMarksCount).toLocaleString()}</strong> awaiting</span>
            </div>
            <label className="marks-entry-page-size">
              <span>Rows</span>
              <select aria-label="Rows per page" value={rowsPerPage} onChange={event => { setRowsPerPage(Number(event.target.value)); setPage(1) }}>
                {[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}
              </select>
              <span>per page</span>
            </label>
          </div>

          <div className="marks-entry-table-wrap" role="region" aria-label="Marks records" tabIndex={0}>
            <table className="erp-table marks-entry-records-table">
              <colgroup>
                <col className="marks-entry-col-student" />
                <col className="marks-entry-col-academic" />
                <col className="marks-entry-col-subject" />
                <col className="marks-entry-col-faculty" />
                <col className="marks-entry-col-exam" />
                <col className="marks-entry-col-score" />
                <col className="marks-entry-col-result" />
                <col className="marks-entry-col-actions" />
              </colgroup>
              <thead>
                <tr>
                  {[
                    'Student Details',
                    'Class & Academic',
                    'Subject',
                    'Faculty Name',
                    'Exam & Assessment',
                    'Marks Scored',
                    'Approval & %',
                    'Actions',
                  ].map(label => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}

                </tr>
              </thead>

              <tbody>
                {visible.map((row, index) => {
                  const summary = getMarksSummary(row)
                  const workflowStatus = row.workflowStatus || row.status || row.examStatus || ''
                  const result = row.resultStatus || row.result || workflowStatus
                  const resultKey = normalized(result)
                  const resultClass = ['pass', 'approved'].includes(resultKey)
                    ? 'is-pass'
                    : ['fail', 'rejected'].includes(resultKey)
                      ? 'is-fail'
                      : 'is-pending'
                  const percentage = row.percentage || summary.percentage
                  const scorePercentage = Number.parseFloat(String(percentage).replace('%', ''))
                  const progressPercentage = Number.isFinite(scorePercentage) ? Math.max(0, Math.min(100, scorePercentage)) : null
                  const studentName = row.studentName || row.registrationNumber || 'Student'
                  const score = row.studentMarks !== '' && row.studentMarks != null
                    ? row.studentMarks
                    : '—'
                  const maximum = row.maximumMarks || row.maxExternal || '—'
                  const examDate = row.examDate
                    ? String(row.examDate).replace('T', ' ').slice(0, 16)
                    : ''
                  const canManageMark = canEdit && ['DRAFT', 'REJECTED'].includes(String(row.workflowStatus || '').toUpperCase())
                  const rowMarkId = String(row.markId || row.id)

                  return (
                    <tr key={row.id || row.registrationNumber || index}>
                      <td className="marks-entry-student-cell">
                        <div className="marks-entry-student-layout">
                          <span className="marks-entry-student-avatar" aria-hidden="true">
                            {studentName.trim().charAt(0).toUpperCase()}
                          </span>
                          <span className="marks-entry-student-copy">
                            <strong>{studentName}</strong>
                            <small>{row.registrationNumber || '—'}</small>
                          </span>
                        </div>
                      </td>

                      <td
                        className="marks-entry-academic-cell"
                        title={[
                          ['Course', row.course],
                          ['Branch', row.branch],
                          ['Semester', row.semester],
                          ['Section', row.section],
                          ['Academic Year', row.academicYear],
                        ]
                          .filter(([, value]) => value)
                          .map(([label, value]) => `${label}: ${value}`)
                          .join('\n') || 'Academic details unavailable'}
                      >
                        <div className="marks-entry-academic-copy">
                          <strong>{[row.course, row.branch].filter(Boolean).join(' · ') || '—'}</strong>
                          <span>
                            {[row.semester, row.section].filter(Boolean).join(' · ')}
                            {[row.semester, row.section].some(Boolean) && row.academicYear ? '  ' : ''}
                            {row.academicYear}
                          </span>
                          <div className="marks-entry-academic-lines">
                            {[
                              ['Course', row.course],
                              ['Branch', row.branch],
                              [
                                'Academic details',
                                [row.semester, row.section, row.academicYear]
                                  .filter(Boolean)
                                  .join(' · '),
                              ],
                            ].map(([label, value]) => (
                            <span key={label}>{value || '—'}</span>
                            ))}
                          </div>
                        </div>
                      </td>

                      <td className="marks-entry-subject-cell">
                        <div className="marks-entry-subject-copy">
                          <strong>{row.subjectName || row.subject || '—'}</strong>
                          {row.subjectCode && <span>{row.subjectCode}</span>}
                        </div>
                      </td>

                      <td className="marks-entry-faculty-cell">
                        <strong>{row.facultyName || row.faculty?.fullName || row.faculty?.facultyName || row.faculty?.name || row.faculty || '—'}</strong>
                      </td>

                      <td className="marks-entry-exam-cell">
                        <div className="marks-entry-exam-copy">
                          <span className="marks-entry-exam-pill">{row.examType || 'Exam not set'}</span>
                          {row.assessmentType && (
                            <span className="marks-entry-assessment-pill">{row.assessmentType}</span>
                          )}
                          {examDate && <small>{examDate}</small>}
                        </div>
                      </td>

                      <td className="marks-entry-score-cell">
                        <div className="marks-entry-score-copy">
                          <strong>{score}</strong>
                          <span>/ {maximum}</span>
                          {row.passingMarks != null && row.passingMarks !== '' && (
                            <small>Min: {row.passingMarks}</small>
                          )}
                          {progressPercentage !== null && <span className="marks-entry-score-track" role="progressbar" aria-label={`Score percentage for ${studentName}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={progressPercentage}><i style={{ width: `${progressPercentage}%` }} /></span>}
                        </div>
                      </td>

                      <td className="marks-entry-result-cell">
                        <div className="marks-entry-result-copy">
                          <span className={'marks-entry-result-pill ' + resultClass}>
                            <i aria-hidden="true" />
                            {result || 'Awaiting review'}
                          </span>
                          {percentage && <strong>{percentage}</strong>}
                        </div>
                      </td>

                      <td className="marks-entry-actions-cell">
                        <div className="table-actions-group marks-entry-row-actions">
                          {canReviewResults && String(row.workflowStatus).toUpperCase() === 'APPROVED' && <ReviewResultLink examId={row.examId} studentId={row.studentId} iconOnly />}
                          {canManageMark && (
                            <>
                              <button
                                type="button"
                                className="table-action-btn action-activate marks-entry-row-action"
                                title={submittingMarkId === rowMarkId ? 'Submitting marks…' : 'Submit for approval'}
                                aria-label={'Submit marks for approval for ' + studentName}
                                aria-busy={submittingMarkId === rowMarkId}
                                disabled={Boolean(submittingMarkId)}
                                onClick={() => setSubmission(row)}
                              >
                                <FiCheck aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="table-action-btn action-edit marks-entry-row-action"
                                title="Edit marks"
                                aria-label={'Edit marks for ' + studentName}
                                disabled={Boolean(submittingMarkId)}
                                onClick={() => editAssessment(row)}
                              >
                                <FiEdit2 aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="table-action-btn action-deactivate marks-entry-row-action"
                                title="Remove draft or rejected marks"
                                aria-label={'Remove draft or rejected marks for ' + studentName}
                                disabled={Boolean(submittingMarkId)}
                                onClick={() => deleteAssessment(row)}
                              >
                                <FiTrash2 aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {filtered.length === 0 && !loading && !loadError && <p className="marks-compact-empty" role="status">{hasFilters ? 'No matching marks records.' : 'No marks have been entered yet.'}</p>}
          </div>

          {filtered.length > rowsPerPage && (
            <TablePagination
              currentPage={page}
              totalPages={Math.ceil(
                filtered.length / rowsPerPage
              )}
              onPageChange={setPage}
            />
          )}
          {filtered.length > 0 && <p className="marks-entry-range" aria-live="polite">Showing {firstVisibleRow.toLocaleString()}–{lastVisibleRow.toLocaleString()} of {filtered.length.toLocaleString()} matching records</p>}
        </article>
      </section>
    </DashboardLayout>
  )
}

return { default: MarksEntry }
})()

// MarksManagement screen and private helpers.
const MarksManagementScreen = (() => {
const Navigate = react_router_domImports_Navigate

function MarksManagement() {
  return <Navigate to="/marks-management/marks-entry" replace />
}

return { default: MarksManagement }
})()

// StudentMarks screen and private helpers.
const StudentMarksScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useState = reactImports_useState
const FiSearch = fiImports_FiSearch
const FiUser = fiImports_FiUser
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const MarksModuleNav = MarksModuleNavScreen.default
const FilterPanel = FilterPanelImports_default
const ExportMenu = ExportMenuImports_default
const TablePagination = TablePaginationImports_default
const EmptyState = EmptyStateImports_default
const academicService = academicServiceImports_default
const getExamTypes = examServiceImports_getExamTypes
const studentService = studentServiceImports_default
const marksApi = apiEndpointsImports_marksApi
const showError = toastImports_showError

const PAGE_SIZE = 10
const clean = value => String(value ?? '').trim()
const normalized = value => clean(value).toLowerCase()
const firstValue = (...values) => values.find(value => value !== undefined && value !== null && clean(value) !== '')
const displayValue = value => {
  if (value && typeof value === 'object') return firstValue(value.name, value.label, value.title, value.value, value.semesterName, '')
  return value
}
const getStudentId = student => clean(firstValue(student?.studentId, student?.id))
const getStudentName = student => clean(firstValue(student?.fullName, student?.personal?.fullName, student?.studentName, student?.name, 'Student'))
const getRegistrationNumber = student => clean(firstValue(student?.registrationNumber, student?.application?.registrationNumber, student?.application?.number, student?.academic?.registrationNumber, student?.academic?.rollNumber, student?.rollNumber, ''))

const columns = [
  ['studentName', 'Student Name'], ['registrationNumber', 'Registration Number'], ['academicYear', 'Academic Year'], ['course', 'Course'], ['branch', 'Branch'], ['semester', 'Semester'], ['section', 'Section'],
  ['subjectCode', 'Subject Code'], ['subjectName', 'Subject'], ['examType', 'Exam Type'], ['assessmentType', 'Assessment Type'], ['examDate', 'Exam Date'],
  ['maxInternal', 'Max Internal'], ['internalMarks', 'Internal Marks'], ['maxExternal', 'Max External'], ['externalMarks', 'External Marks'],
  ['maximumMarks', 'Maximum Marks'], ['passingMarks', 'Passing Marks'], ['totalMarks', 'Total Marks'], ['grade', 'Grade'], ['gradePoint', 'Grade Point'], ['status', 'Result'],
].map(([key, label]) => ({ key, value: key, label }))
const matchesStudent = (record, student) => {
  const selectedId = getStudentId(student)
  const resultIds = [record.studentId, record.studentProfileId, record.student?.studentId, record.student?.id, record.profileId].map(normalized).filter(Boolean)
  if (selectedId && resultIds.includes(normalized(selectedId))) return true

  const selectedRegistration = normalized(getRegistrationNumber(student))
  const resultRegistration = normalized(firstValue(record.registrationNumber, record.rollNumber, record.enrollmentNo, record.admissionNumber, record.student?.registrationNumber, record.student?.rollNumber, ''))
  if (selectedRegistration && resultRegistration) return selectedRegistration === resultRegistration

  const hasStrongId = Boolean(selectedId || resultIds.length || selectedRegistration || resultRegistration)
  return !hasStrongId && normalized(firstValue(record.studentName, record.name, record.student?.name, '')) === normalized(getStudentName(student))
}

const resultRow = (sheet, record, student, index) => {
  const maxInternal = firstValue(sheet.maxInternal, sheet.maximumInternalMarks, sheet.internalMaxMarks, record.maxInternal, '')
  const maxExternal = firstValue(sheet.maxExternal, sheet.maximumExternalMarks, sheet.externalMaxMarks, record.maxExternal, '')
  const totalMaximum = maxInternal !== '' && maxExternal !== '' && Number.isFinite(Number(maxInternal)) && Number.isFinite(Number(maxExternal))
    ? Number(maxInternal) + Number(maxExternal)
    : ''
  const internalMarks = firstValue(record.internalMarks, record.internal, record.internalScore, '')
  const externalMarks = firstValue(record.externalMarks, record.external, record.externalScore, '')
  const totalMarks = firstValue(record.totalMarks, record.marksObtained, record.obtainedMarks,
    internalMarks !== '' && externalMarks !== '' ? Number(internalMarks) + Number(externalMarks) : '', '')
  const sheetId = firstValue(sheet.id, sheet.resultId, sheet.resultSheetId, sheet.subjectCode, `exam-${index}`)

  return {
    id: `${sheetId}-${getStudentId(student)}-${index}`,
    studentName: getStudentName(student),
    registrationNumber: getRegistrationNumber(student),
    academicYear: displayValue(firstValue(sheet.academicYear, sheet.academicYearName, student.academic?.academicYear, '')),
    course: displayValue(firstValue(sheet.course, sheet.courseName, student.academic?.course, '')),
    branch: displayValue(firstValue(sheet.branch, sheet.branchName, student.academic?.branch, '')),
    semester: displayValue(firstValue(sheet.semester, sheet.semesterName, student.academic?.semester, '')),
    section: displayValue(firstValue(sheet.section, sheet.sectionName, student.academic?.section, '')),
    subjectCode: firstValue(sheet.subjectCode, record.subjectCode, ''),
    subjectName: firstValue(sheet.subjectName, sheet.subject, record.subjectName, record.subject, ''),
    examType: firstValue(sheet.examType, sheet.examName, sheet.examinationName, record.examType, ''),
    assessmentType: firstValue(sheet.assessmentType, record.assessmentType, ''),
    examDate: firstValue(sheet.examDate, sheet.examinationDate, sheet.date, record.examDate, ''),
    maxInternal,
    internalMarks,
    maxExternal,
    externalMarks,
    maximumMarks: firstValue(sheet.maximumMarks, sheet.maxMarks, record.maximumMarks, totalMaximum, ''),
    passingMarks: firstValue(sheet.passingMarks, sheet.minimumPassingMarks, record.passingMarks, ''),
    totalMarks,
    grade: firstValue(record.grade, record.resultGrade, ''),
    gradePoint: firstValue(record.gradePoint, record.points, ''),
    status: firstValue(record.status, record.resultStatus, ''),
  }
}

function StudentMarks() {
  const [students, setStudents] = useState([])
  const [resultSheets, setResultSheets] = useState([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [course, setCourse] = useState('')
  const [branch, setBranch] = useState('')
  const [semester, setSemester] = useState('')
  const [examType, setExamType] = useState('')
  const [page, setPage] = useState(1)
  const [studentSearch, setStudentSearch] = useState('')
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false)
  const [lookupOptions, setLookupOptions] = useState({ academicYears: [], courses: [], branches: [], examTypes: [] })

  useEffect(() => {
    let active = true
    studentService.getAllProfiles().then(students => {
      if (!active) return
      setStudents(Array.isArray(students) ? students : [])
      setLoading(false)
    }).catch(error => {
      if (!active) return
      setLoadError(error.message || 'Students could not be loaded.')
      showError(error)
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    Promise.allSettled([
      academicService.getAcademicYears(false),
      academicService.getCourses({}, false),
      academicService.getBranches(null, false),
      Promise.resolve(getExamTypes()),
    ]).then(([years, courses, branches, exams]) => {
      if (!active) return
      setLookupOptions({
        academicYears: years.status === 'fulfilled' && Array.isArray(years.value) ? years.value : [],
        courses: courses.status === 'fulfilled' && Array.isArray(courses.value) ? courses.value : [],
        branches: branches.status === 'fulfilled' && Array.isArray(branches.value) ? branches.value : [],
        examTypes: exams.status === 'fulfilled' && Array.isArray(exams.value) ? exams.value : [],
      })
    })
    return () => { active = false }
  }, [])

  const studentOptions = useMemo(() => [...students].sort((left, right) => getStudentName(left).localeCompare(getStudentName(right))), [students])
  const selectedStudent = studentOptions.find(student => getStudentId(student) === selectedStudentId)
  useEffect(() => {
    if (!selectedStudentId) {
      setResultSheets([])
      return undefined
    }
    let active = true
    const loadStudentReport = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const studentId = Number(selectedStudentId)
        if (!Number.isSafeInteger(studentId) || studentId <= 0) throw new Error('The selected student has an invalid ID.')
        const marks = await marksApi.list({ studentId })
        const examIds = [...new Set(marks.map(mark => Number(mark.examId)).filter(id => Number.isSafeInteger(id) && id > 0))]
        const responses = await Promise.allSettled(examIds.map(examId => marksApi.studentReport({ examId, studentId })))
        if (!active) return
        const reports = responses.flatMap(response => response.status === 'fulfilled' && response.value ? [response.value] : [])
        setResultSheets(reports.map(report => ({
          examId: report.examId,
          examCode: report.examCode,
          examName: report.examName,
          examType: report.examName || report.examCode,
          records: (Array.isArray(report.subjects) ? report.subjects : []).map(subject => ({
            studentId: report.studentId,
            studentName: report.studentName,
            registrationNumber: report.studentCode,
            studentCode: report.studentCode,
            subjectId: subject.subjectId,
            subjectCode: subject.subjectCode,
            subjectName: subject.subjectName,
            marksObtained: subject.marksObtained,
            totalMarks: subject.marksObtained,
            maxMarks: subject.maxMarks,
            maximumMarks: subject.maxMarks,
            grade: subject.grade,
            status: subject.workflowStatus,
          })),
        })))
        const failed = responses.find(response => response.status === 'rejected')
        if (failed) {
          setLoadError(failed.reason?.message || 'Some examination marks reports could not be loaded.')
          showError(failed.reason)
        }
      } catch (error) {
        if (!active) return
        setResultSheets([])
        setLoadError(error.message || 'Student marks report could not be loaded.')
        showError(error)
      } finally {
        if (active) setLoading(false)
      }
    }
    loadStudentReport()
    return () => { active = false }
  }, [selectedStudentId])
  const matchingStudents = studentOptions.filter(student => (getStudentName(student) + ' ' + getRegistrationNumber(student)).toLowerCase().includes(studentSearch.trim().toLowerCase()))
  const studentRows = useMemo(() => {
    if (!selectedStudent) return []
    return resultSheets.flatMap((sheet, index) => (Array.isArray(sheet.records) ? sheet.records : [])
      .filter(record => matchesStudent(record, selectedStudent))
      .map(record => resultRow(sheet, record, selectedStudent, index)))
  }, [resultSheets, selectedStudent])

  const optionsFor = key => {
    if (key === 'semester') return Array.from({ length: 8 }, (_, index) => 'Semester ' + (index + 1))
    const values = studentRows.map(row => row[key])
    const add = value => { const label = clean(displayValue(value)); if (label) values.push(label) }
    if (key === 'academicYear') {
      lookupOptions.academicYears.forEach(item => add(firstValue(item.name, item.academicYearName, item.label)))
      students.forEach(student => add(firstValue(student.academic?.academicYear, student.academicYear)))
      resultSheets.forEach(sheet => add(firstValue(sheet.academicYear, sheet.academicYearName)))
    }
    if (key === 'course') {
      lookupOptions.courses.forEach(item => add(firstValue(item.name, item.courseName, item.label)))
      students.forEach(student => add(firstValue(student.academic?.course, student.academic?.courseName, student.course)))
      resultSheets.forEach(sheet => add(firstValue(sheet.course, sheet.courseName)))
    }
    if (key === 'branch') {
      lookupOptions.branches.forEach(item => add(firstValue(item.name, item.branchName, item.label)))
      students.forEach(student => add(firstValue(student.academic?.branch, student.academic?.branchName, student.branch)))
      resultSheets.forEach(sheet => add(firstValue(sheet.branch, sheet.branchName)))
    }
    if (key === 'examType') {
      lookupOptions.examTypes.forEach(item => add(firstValue(item.name, item.examType, item.examTypeName, item.label, item)))
      resultSheets.forEach(sheet => {
      add(firstValue(sheet.examType, sheet.examName, sheet.examinationName))
      ;(Array.isArray(sheet.records) ? sheet.records : []).forEach(record => add(firstValue(record.examType, record.assessmentType)))
      })
    }
    return [...new Set(values.map(value => clean(displayValue(value))).filter(Boolean))].sort((left, right) => left.localeCompare(right))
  }
  const filteredRows = useMemo(() => studentRows.filter(row => {
    const search = query.trim().toLowerCase()
    const matchesSearch = !search || `${row.subjectCode} ${row.subjectName} ${row.examType} ${row.assessmentType}`.toLowerCase().includes(search)
    return matchesSearch
      && (!academicYear || row.academicYear === academicYear)
      && (!course || row.course === course)
      && (!branch || row.branch === branch)
      && (!semester || clean(row.semester).toLowerCase().replace(/^semester\s*/, '') === semester.toLowerCase().replace(/^semester\s*/, ''))
      && (!examType || row.examType === examType)
  }), [studentRows, query, academicYear, course, branch, semester, examType])
  const visibleRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasFilters = Boolean(query || academicYear || course || branch || semester || examType)

  const selectStudent = value => {
    setSelectedStudentId(value)
    setAcademicYear('')
    setCourse('')
    setBranch('')
    setSemester('')
    setExamType('')
    setQuery('')
    setPage(1)
  }
  const clearFilters = () => {
    setQuery('')
    setAcademicYear('')
    setCourse('')
    setBranch('')
    setSemester('')
    setExamType('')
    setPage(1)
  }

  return (
    <DashboardLayout>
      <section className="marks-management-student-marks">
        <PageHeader
          className="marks-module-page-header"
          title="Student Marks"
          subtitle="Look up a student to review their examination history across subjects."
          breadcrumb={[{ label: 'Marks Management', link: '/marks-management' }, 'Student Marks']}
          compactSummary={[
            { label: 'Students', value: studentOptions.length, tone: 'warning' },
            { label: 'Result Sheets', value: resultSheets.length },
            { label: 'Student Records', value: selectedStudent ? studentRows.length : '—', tone: 'completed' },
            { label: 'Matching Records', value: selectedStudent ? filteredRows.length : '—', tone: 'active' },
          ]}
        />
        <MarksModuleNav />

        <article className="erp-card student-marks-card">
          <header className="erp-card-header student-marks-card__header">
            <div><h2 className="erp-card-title">{selectedStudent ? `${getStudentName(selectedStudent)} â€” Marks` : 'Student Marks Records'}</h2><p className="erp-card-subtitle">{selectedStudent ? 'Showing this studentâ€™s details and examination marks.' : 'Select one student to view only their details and marks.'}</p></div>
            {selectedStudent && <div className="student-marks-header-actions"><span className="student-marks-count">{filteredRows.length} {filteredRows.length === 1 ? 'record' : 'records'}</span><button type="button" className="student-marks-back-button" onClick={() => selectStudent('')}>Change Student</button></div>}
          </header>

          {!selectedStudent && <div className="student-marks-student-picker">
            <FiUser aria-hidden="true" />
            <div className="student-marks-student-field"><label htmlFor="student-marks-student-search">Student Name</label><div className="student-marks-student-searchbox"><FiSearch aria-hidden="true" /><input id="student-marks-student-search" type="text" role="combobox" aria-autocomplete="list" aria-expanded={studentDropdownOpen} aria-controls="student-marks-student-options" placeholder={loading ? 'Loading students…' : 'Search or select a student'} value={studentDropdownOpen ? studentSearch : selectedStudent ? (getStudentName(selectedStudent) + (getRegistrationNumber(selectedStudent) ? ' · ' + getRegistrationNumber(selectedStudent) : '')) : studentSearch} disabled={loading || !studentOptions.length} onFocus={() => { setStudentSearch(''); setStudentDropdownOpen(true) }} onClick={() => { if (!studentDropdownOpen) { setStudentSearch(''); setStudentDropdownOpen(true) } }} onChange={event => { setStudentSearch(event.target.value); setStudentDropdownOpen(true) }} onKeyDown={event => { if (event.key === 'Escape') setStudentDropdownOpen(false); if (event.key === 'Enter' && matchingStudents.length) { event.preventDefault(); selectStudent(getStudentId(matchingStudents[0])); setStudentDropdownOpen(false) } }} /></div>{studentDropdownOpen && <ul className="student-marks-student-options" id="student-marks-student-options" role="listbox" aria-label="Students">{matchingStudents.length ? matchingStudents.map(student => <li key={getStudentId(student)} role="option" aria-selected={getStudentId(student) === selectedStudentId}><button type="button" onClick={() => { selectStudent(getStudentId(student)); setStudentDropdownOpen(false); setStudentSearch('') }}><strong>{getStudentName(student)}</strong>{getRegistrationNumber(student) && <span>{getRegistrationNumber(student)}</span>}</button></li>) : <li className="student-marks-student-empty">No students match this search.</li>}</ul>}</div>
          </div>}

          {selectedStudent && <div className="student-marks-profile">
            <div><small>Student</small><strong>{getStudentName(selectedStudent)}</strong></div>
            <div><small>Registration Number</small><strong>{getRegistrationNumber(selectedStudent) || 'â€”'}</strong></div>
            <div><small>Course / Branch</small><strong>{[displayValue(selectedStudent.academic?.course), displayValue(selectedStudent.academic?.branch)].filter(Boolean).join(' / ') || 'â€”'}</strong></div>
            <div><small>Semester / Section</small><strong>{[displayValue(selectedStudent.academic?.semester), displayValue(selectedStudent.academic?.section)].filter(Boolean).join(' / ') || 'â€”'}</strong></div>
          </div>}

          {loadError && <p className="student-marks-error" role="alert">{loadError}</p>}

          {selectedStudent && <FilterPanel
            active={hasFilters}
            onClear={clearFilters}
            className="student-marks-filters"
            actions={<div className="student-marks-header-actions"><ExportMenu rows={filteredRows} columns={columns} title="Student Marks" filename={`student-marks-${getRegistrationNumber(selectedStudent) || 'records'}`} scope="All matching marks" allowEmpty /></div>}
          >
            <div className="student-marks-search-wrap"><label className="student-marks-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Search student marks" placeholder="Search subject or exam" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></label></div>
            <label className="student-marks-filter"><span>Academic Year</span><ProjectSelect value={academicYear} onChange={event => { setAcademicYear(event.target.value); setPage(1) }}><option value="">All academic years</option>{optionsFor('academicYear').map(value => <option key={value}>{value}</option>)}</ProjectSelect></label>
            <label className="student-marks-filter"><span>Course</span><ProjectSelect value={course} onChange={event => { setCourse(event.target.value); setPage(1) }}><option value="">All courses</option>{optionsFor('course').map(value => <option key={value}>{value}</option>)}</ProjectSelect></label>
            <label className="student-marks-filter"><span>Branch</span><ProjectSelect value={branch} onChange={event => { setBranch(event.target.value); setPage(1) }}><option value="">All branches</option>{optionsFor('branch').map(value => <option key={value}>{value}</option>)}</ProjectSelect></label>
            <label className="student-marks-filter"><span>Semester</span><ProjectSelect value={semester} onChange={event => { setSemester(event.target.value); setPage(1) }}><option value="">All semesters</option>{optionsFor('semester').map(value => <option key={value}>{value}</option>)}</ProjectSelect></label>
            <label className="student-marks-filter"><span>Exam Type</span><ProjectSelect value={examType} onChange={event => { setExamType(event.target.value); setPage(1) }}><option value="">All exam types</option>{optionsFor('examType').map(value => <option key={value}>{value}</option>)}</ProjectSelect></label>
          </FilterPanel>}

          {loading && <p className="student-marks-loading" role="status">Loading students and examination records...</p>}
          {selectedStudent && !loading && filteredRows.length === 0 && <EmptyState title={hasFilters ? 'No matching marks' : 'No examination marks found'} description={hasFilters ? 'Adjust or clear the filters to see more records.' : 'There are no published marks records for this student yet.'} />}
          {selectedStudent && !loading && filteredRows.length > 0 && (
            <div className="student-marks-table-wrap">
              <table className="erp-table student-marks-table">
                <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
                <tbody>{visibleRows.map(row => <tr key={row.id}>{columns.map(column => <td key={column.key}>{clean(row[column.key]) || '—'}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          {selectedStudent && filteredRows.length > PAGE_SIZE && <TablePagination currentPage={page} totalPages={Math.ceil(filteredRows.length / PAGE_SIZE)} onPageChange={setPage} />}
        </article>
      </section>
    </DashboardLayout>
  )
}

return { default: StudentMarks }
})()

// SubjectMarksReport screen and private helpers.
const SubjectMarksReportScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useRef = reactImports_useRef
const useState = reactImports_useState
const FiBookOpen = fiImports_FiBookOpen
const FiSearch = fiImports_FiSearch
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const MarksModuleNav = MarksModuleNavScreen.default
const FilterPanel = FilterPanelImports_default
const ExportMenu = ExportMenuImports_default
const TablePagination = TablePaginationImports_default
const EmptyState = EmptyStateImports_default
const academicService = academicServiceImports_default
const getExamTypes = examServiceImports_getExamTypes
const studentService = studentServiceImports_default
const subjectService = subjectServiceImports_default
const marksApi = apiEndpointsImports_marksApi
const showError = toastImports_showError

const PAGE_SIZE = 10
const clean = value => String(value ?? '').trim()
const norm = value => clean(value).toLowerCase()
const first = (...values) => values.find(value => value !== undefined && value !== null && clean(value) !== '')
const display = value => value && typeof value === 'object' ? first(value.name, value.label, value.title, value.value, value.semesterName, '') : value
const getId = student => clean(first(student?.studentId, student?.id))
const getName = student => clean(first(student?.fullName, student?.personal?.fullName, student?.studentName, student?.name, 'Student'))
const getReg = student => clean(first(student?.registrationNumber, student?.application?.registrationNumber, student?.academic?.registrationNumber, student?.academic?.rollNumber, student?.rollNumber, ''))
const keyFor = (code, name) => norm(first(code, name, 'unknown'))
const columns = [['studentName','Student Name'],['registrationNumber','Registration Number'],['academicYear','Academic Year'],['course','Course'],['branch','Branch'],['semester','Semester'],['section','Section'],['subjectCode','Subject Code'],['subjectName','Subject'],['examType','Exam Type'],['assessmentType','Assessment Type'],['examDate','Exam Date'],['maxInternal','Max Internal'],['internalMarks','Internal Marks'],['maxExternal','Max External'],['externalMarks','External Marks'],['maximumMarks','Maximum Marks'],['passingMarks','Passing Marks'],['totalMarks','Total Marks'],['grade','Grade'],['gradePoint','Grade Point'],['status','Result']].map(([key,label]) => ({ key, value:key, label }))

function SubjectMarksReport() {
  const [students,setStudents] = useState([]), [sheets,setSheets] = useState([]), [subjectCatalog,setSubjectCatalog] = useState([]), [lookupOptions,setLookupOptions] = useState({ academicYears: [], courses: [], branches: [], examTypes: [] }), [loading,setLoading] = useState(true), [loadError,setLoadError] = useState('')
  const [subjectSummaries,setSubjectSummaries] = useState([])
  const [subject,setSubject] = useState(''), [subjectQuery,setSubjectQuery] = useState(''), [subjectOpen,setSubjectOpen] = useState(false), [query,setQuery] = useState(''), [year,setYear] = useState(''), [course,setCourse] = useState(''), [branch,setBranch] = useState(''), [semester,setSemester] = useState(''), [exam,setExam] = useState(''), [page,setPage] = useState(1)
  useEffect(() => {
    let active = true
    Promise.allSettled([
      studentService.getAllProfiles(),
      marksApi.list(),
      subjectService.getSubjects({ liveOnly: true }),
    ]).then(([studentsResult, marksResult, liveSubjects]) => {
      if (!active) return
      if (studentsResult.status === 'fulfilled') setStudents(Array.isArray(studentsResult.value) ? studentsResult.value : [])
      if (marksResult.status === 'fulfilled') {
        const grouped = new Map()
        marksResult.value.forEach(mark => {
          const key = `${mark.examId}|${mark.subjectId}`
          if (!grouped.has(key)) grouped.set(key, {
            id: key,
            examId: mark.examId,
            examCode: mark.examCode,
            examName: mark.examName,
            examType: mark.examName || mark.examCode,
            subjectId: mark.subjectId,
            subjectCode: mark.subjectCode,
            subjectName: mark.subjectName,
            records: [],
          })
          grouped.get(key).records.push({
            ...mark,
            totalMarks: mark.marksObtained,
            maximumMarks: mark.maxMarks,
            status: mark.workflowStatus,
          })
        })
        setSheets([...grouped.values()])
      }
      const catalogs = liveSubjects.status === 'fulfilled' && Array.isArray(liveSubjects.value)
        ? liveSubjects.value.flatMap(expandSubjectMappings)
        : []
      setSubjectCatalog(catalogs)
      const errors = [studentsResult, marksResult].filter(item => item.status === 'rejected')
      if (errors.length) {
        setLoadError(errors.map(item => item.reason?.message).filter(Boolean).join(' ') || 'Marks data could not be loaded.')
        errors.forEach(item => showError(item.reason))
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    Promise.allSettled([
      academicService.getAcademicYears(false),
      academicService.getCourses({}, false),
      academicService.getBranches(null, false),
      Promise.resolve(getExamTypes()),
    ]).then(([years, courses, branches, exams]) => {
      if (!active) return
      setLookupOptions({
        academicYears: years.status === 'fulfilled' && Array.isArray(years.value) ? years.value : [],
        courses: courses.status === 'fulfilled' && Array.isArray(courses.value) ? courses.value : [],
        branches: branches.status === 'fulfilled' && Array.isArray(branches.value) ? branches.value : [],
        examTypes: exams.status === 'fulfilled' && Array.isArray(exams.value) ? exams.value : [],
      })
    })
    return () => { active = false }
  }, [])
  const studentMap = useMemo(() => { const map=new Map(); students.forEach(s=>[getId(s),getReg(s)].filter(Boolean).forEach(id=>map.set(norm(id),s))); return map },[students])
  const subjects = useMemo(() => { const map=new Map(); [...subjectCatalog,...sheets].forEach(s=>{const code=clean(first(s.subjectCode,s.code,'')), name=clean(first(s.subjectName,s.subject,s.name,s.label,'')), key=keyFor(code,name); if(key!=='unknown'&&!map.has(key))map.set(key,{key,code,name,id:first(s.subjectId,s.id,'')})}); return [...map.values()].sort((a,b)=>(a.name||a.code).localeCompare(b.name||b.code)) },[subjectCatalog,sheets])
  const selected=subjects.find(s=>s.key===subject)
  useEffect(() => {
    if (!selected || !Number.isSafeInteger(Number(selected.id)) || Number(selected.id) <= 0) {
      setSubjectSummaries([])
      return undefined
    }
    let active = true
    const examIds = [...new Set(sheets
      .filter(sheet => keyFor(sheet.subjectCode, sheet.subjectName) === selected.key)
      .map(sheet => Number(sheet.examId))
      .filter(id => Number.isSafeInteger(id) && id > 0))]
    Promise.allSettled(examIds.map(examId => marksApi.subjectReport({
      examId,
      subjectId: Number(selected.id),
    }))).then(responses => {
      if (!active) return
      setSubjectSummaries(responses.flatMap(response => response.status === 'fulfilled' ? response.value : []))
      const failed = responses.find(response => response.status === 'rejected')
      if (failed) {
        setLoadError(failed.reason?.message || 'Subject marks summaries could not be loaded.')
        showError(failed.reason)
      }
    })
    return () => { active = false }
  }, [selected, sheets])
  const subjectPicker=useRef(null)
  const subjectLabel=s=>[s.code,s.name].filter(Boolean).join(' · ')
  const visibleSubjects=subjects.filter(s=>!subjectQuery.trim()||subjectLabel(s).toLowerCase().includes(subjectQuery.trim().toLowerCase()))
  useEffect(()=>{if(!subjectOpen)return undefined;const dismiss=e=>{if(!subjectPicker.current?.contains(e.target))setSubjectOpen(false)};document.addEventListener('pointerdown',dismiss);return()=>document.removeEventListener('pointerdown',dismiss)},[subjectOpen])
  const rows=useMemo(()=>{if(!selected)return[];return sheets.flatMap((sheet,si)=>{const code=clean(first(sheet.subjectCode,sheet.code,'')),name=clean(first(sheet.subjectName,sheet.subject,''));if(keyFor(code,name)!==selected.key)return[];return(Array.isArray(sheet.records)?sheet.records:[]).map((record,ri)=>{const student=studentMap.get(norm(first(record.studentId,record.studentProfileId,record.profileId,record.registrationNumber,record.rollNumber,record.student?.studentId,record.student?.id,'')))||record.student||{};const internal=first(record.internalMarks,record.internal,record.internalScore,''),external=first(record.externalMarks,record.external,record.externalScore,''),total=first(record.totalMarks,record.marksObtained,record.obtainedMarks,internal!==''&&external!==''?Number(internal)+Number(external):'');const maxInternal=first(sheet.maxInternal,sheet.maximumInternalMarks,sheet.internalMaxMarks,record.maxInternal,''),maxExternal=first(sheet.maxExternal,sheet.maximumExternalMarks,sheet.externalMaxMarks,record.maxExternal,'');return{id:String(first(record.studentId,record.id,record.registrationNumber,si+'-'+ri))+'-'+si+'-'+ri,studentName:getName(student)!=='Student'?getName(student):first(record.studentName,record.name,record.student?.name,'Student'),registrationNumber:getReg(student)||first(record.registrationNumber,record.rollNumber,record.enrollmentNo,''),academicYear:display(first(sheet.academicYear,sheet.academicYearName,student.academic?.academicYear,'')),course:display(first(sheet.course,sheet.courseName,student.academic?.course,'')),branch:display(first(sheet.branch,sheet.branchName,student.academic?.branch,'')),semester:display(first(sheet.semester,sheet.semesterName,student.academic?.semester,'')),section:display(first(sheet.section,sheet.sectionName,student.academic?.section,'')),subjectCode:code,subjectName:name,examType:first(sheet.examType,sheet.examName,sheet.examinationName,record.examType,''),assessmentType:first(sheet.assessmentType,record.assessmentType,''),examDate:first(sheet.examDate,sheet.examinationDate,sheet.date,record.examDate,''),maxInternal,internalMarks:internal,maxExternal,externalMarks:external,maximumMarks:first(sheet.maximumMarks,sheet.maxMarks,record.maximumMarks,maxInternal!==''&&maxExternal!==''?Number(maxInternal)+Number(maxExternal):''),passingMarks:first(sheet.passingMarks,sheet.minimumPassingMarks,record.passingMarks,''),totalMarks:total,grade:first(record.grade,record.resultGrade,''),gradePoint:first(record.gradePoint,record.points,''),status:first(record.status,record.resultStatus,'')}})})},[sheets,selected,studentMap])
  const optionsFor = key => {
    if (key === 'semester') return Array.from({ length: 8 }, (_, index) => 'Semester ' + (index + 1))
    const values = rows.map(row => row[key])
    const add = value => { const label = clean(display(value)); if (label) values.push(label) }
    if (key === 'academicYear') {
      lookupOptions.academicYears.forEach(item => add(first(item.name, item.academicYearName, item.label, '')))
      students.forEach(student => add(first(student.academic?.academicYear, student.academicYear, '')))
      sheets.forEach(sheet => add(first(sheet.academicYear, sheet.academicYearName, '')))
    }
    if (key === 'course') {
      lookupOptions.courses.forEach(item => add(first(item.name, item.courseName, item.label, '')))
      students.forEach(student => add(first(student.academic?.course, student.academic?.courseName, student.course, '')))
      sheets.forEach(sheet => add(first(sheet.course, sheet.courseName, '')))
    }
    if (key === 'branch') {
      lookupOptions.branches.forEach(item => add(first(item.name, item.branchName, item.label, '')))
      students.forEach(student => add(first(student.academic?.branch, student.academic?.branchName, student.branch, '')))
      sheets.forEach(sheet => add(first(sheet.branch, sheet.branchName, '')))
    }
    if (key === 'examType') {
      lookupOptions.examTypes.forEach(item => add(first(item.name, item.examType, item.examTypeName, item.label, item, '')))
      sheets.forEach(sheet => {
      add(first(sheet.examType, sheet.examName, sheet.examinationName, ''))
      ;(Array.isArray(sheet.records) ? sheet.records : []).forEach(record => add(first(record.examType, record.assessmentType, '')))
      })
    }
    return [...new Set(values.map(value => clean(display(value))).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  }
  const filtered=useMemo(()=>rows.filter(r=>{const q=query.trim().toLowerCase();return(!q||[r.studentName,r.registrationNumber,r.examType,r.assessmentType].join(' ').toLowerCase().includes(q))&&(!year||r.academicYear===year)&&(!course||r.course===course)&&(!branch||r.branch===branch)&&(!semester||clean(r.semester).toLowerCase().replace(/^semester\s*/,'')===semester.toLowerCase().replace(/^semester\s*/,''))&&(!exam||r.examType===exam)}),[rows,query,year,course,branch,semester,exam])
  const clear=()=>{setQuery('');setYear('');setCourse('');setBranch('');setSemester('');setExam('');setPage(1)}
  const numeric=filtered.map(r=>Number(r.totalMarks)).filter(Number.isFinite), avg=numeric.length?(numeric.reduce((a,b)=>a+b,0)/numeric.length).toFixed(1):'—', outcomes=filtered.map(r=>{const status=norm(r.status);if(status.includes('fail')||status.includes('not pass'))return false;if(status.includes('pass'))return true;const threshold=Number(r.passingMarks),marks=Number(r.totalMarks);return r.passingMarks!==''&&Number.isFinite(threshold)&&Number.isFinite(marks)?marks>=threshold:null}).filter(value=>value!==null), passed=outcomes.filter(Boolean).length, passRate=outcomes.length?Math.round(passed/outcomes.length*100)+'%':'—'
  const active=Boolean(query||year||course||branch||semester||exam), visible=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE)
  return <DashboardLayout><section className="marks-management-subject-marks-report"><PageHeader
  className="marks-module-page-header"
  title="Subject Marks Report"
  subtitle={selected ? `Performance snapshot for ${selected.name || selected.code}.` : 'Select a subject to explore marks and performance.'}
  breadcrumb={[{ label: 'Marks Management', link: '/marks-management' }, 'Subject Marks Report']}
  compactSummary={[
    { label: 'Matching Records', value: selected ? filtered.length : '—', tone: 'warning' },
    { label: 'Average Marks', value: selected ? avg : '—', tone: 'completed' },
    { label: 'Pass Rate', value: selected ? passRate : '—', tone: 'active' },
    { label: 'Available Subjects', value: subjects.length },
  ]}
/><MarksModuleNav/><article className="erp-card subject-marks-report-card"><header className="erp-card-header subject-marks-report-card__header"><div><h2 className="erp-card-title">Subject Marks Report</h2><p className="erp-card-subtitle">Review and export student performance for a subject across examinations.</p></div>{selected&&<span className="subject-marks-report-count">{filtered.length} {filtered.length===1?'record':'records'}{subjectSummaries.length ? ` · ${subjectSummaries.length} exam summaries loaded` : ''}</span>}</header>
  <div className="subject-marks-report-picker" ref={subjectPicker}><FiBookOpen aria-hidden="true"/><div className="subject-marks-report-subject-field"><label htmlFor="subject-marks-subject-search">Subject</label><div className="subject-marks-report-subject-search"><FiSearch aria-hidden="true"/><input id="subject-marks-subject-search" type="text" role="combobox" aria-autocomplete="list" aria-expanded={subjectOpen} aria-controls="subject-marks-subject-options" placeholder={loading?'Loading subjects…':'Search or select a subject'} value={subjectOpen?subjectQuery:(selected?subjectLabel(selected):subjectQuery)} disabled={loading||!subjects.length} onFocus={()=>{setSubjectQuery('');setSubjectOpen(true)}} onClick={()=>{if(!subjectOpen){setSubjectQuery('');setSubjectOpen(true)}}} onChange={e=>{setSubjectQuery(e.target.value);setSubjectOpen(true)}} onKeyDown={e=>{if(e.key==='Escape')setSubjectOpen(false);if(e.key==='Enter'&&visibleSubjects.length){e.preventDefault();const choice=visibleSubjects[0];setSubject(choice.key);setSubjectQuery(subjectLabel(choice));setSubjectOpen(false);clear()}}}/></div>{subjectOpen&&<ul className="subject-marks-report-subject-options" id="subject-marks-subject-options" role="listbox" aria-label="Subjects">{visibleSubjects.length?visibleSubjects.map(s=><li key={s.key} role="option" aria-selected={s.key===subject}><button type="button" onClick={()=>{setSubject(s.key);setSubjectQuery(subjectLabel(s));setSubjectOpen(false);clear()}}>{s.code&&<strong>{s.code}</strong>}<span>{s.name||s.code}</span></button></li>):<li className="subject-marks-report-no-subjects">No subjects match this search.</li>}</ul>}</div></div>
  {selected&&<>
  <FilterPanel active={active} onClear={clear} className="subject-marks-report-filters" actions={<div className="student-marks-header-actions"><ExportMenu rows={filtered} columns={columns} title="Subject Marks Report" filename={'subject-marks-'+(selected.code||selected.name||'report')} scope="All matching marks" allowEmpty/></div>}><div className="subject-marks-report-search-wrap"><label className="subject-marks-report-search"><FiSearch aria-hidden="true"/><input type="search" aria-label="Search subject marks" placeholder="Search student or exam" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label></div>
  <label className="subject-marks-report-filter"><span>Academic Year</span><ProjectSelect value={year} onChange={e=>{setYear(e.target.value);setPage(1)}}><option value="">All academic years</option>{optionsFor('academicYear').map(v=><option key={v}>{v}</option>)}</ProjectSelect></label><label className="subject-marks-report-filter"><span>Course</span><ProjectSelect value={course} onChange={e=>{setCourse(e.target.value);setPage(1)}}><option value="">All courses</option>{optionsFor('course').map(v=><option key={v}>{v}</option>)}</ProjectSelect></label><label className="subject-marks-report-filter"><span>Branch</span><ProjectSelect value={branch} onChange={e=>{setBranch(e.target.value);setPage(1)}}><option value="">All branches</option>{optionsFor('branch').map(v=><option key={v}>{v}</option>)}</ProjectSelect></label><label className="subject-marks-report-filter"><span>Semester</span><ProjectSelect value={semester} onChange={e=>{setSemester(e.target.value);setPage(1)}}><option value="">All semesters</option>{optionsFor('semester').map(v=><option key={v}>{v}</option>)}</ProjectSelect></label><label className="subject-marks-report-filter"><span>Exam Type</span><ProjectSelect value={exam} onChange={e=>{setExam(e.target.value);setPage(1)}}><option value="">All exam types</option>{optionsFor('examType').map(v=><option key={v}>{v}</option>)}</ProjectSelect></label></FilterPanel></>}
  {loadError&&<p className="subject-marks-report-error" role="alert">{loadError}</p>}{loading&&<p className="subject-marks-report-loading" role="status">Loading subjects and examination records...</p>}{!loading&&!selected&&!subjects.length&&<EmptyState title="No subject marks found" description="Published result sheets will appear here once they are available."/>}{selected&&!loading&&!filtered.length&&<EmptyState title={active?'No matching marks':'No examination marks found'} description={active?'Adjust or clear the filters to see more records.':'There are no published marks records for this subject yet.'}/>}
  {selected&&!loading&&filtered.length>0&&<div className="subject-marks-report-table-wrap"><table className="erp-table subject-marks-report-table"><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{visible.map(row=><tr key={row.id}>{columns.map(c=><td key={c.key}>{clean(row[c.key])||'—'}</td>)}</tr>)}</tbody></table></div>}{selected&&filtered.length>PAGE_SIZE&&<TablePagination currentPage={page} totalPages={Math.ceil(filtered.length/PAGE_SIZE)} onPageChange={setPage}/>}</article></section></DashboardLayout>
}

return { default: SubjectMarksReport }
})()

export const MarksModuleNav = MarksModuleNavScreen.default
export const BulkMarksUpload = BulkMarksUploadScreen.default
export const EditMarks = EditMarksScreen.default
export const MarksApproval = MarksApprovalScreen.default
export const MarksEntry = MarksEntryScreen.default
export const MarksManagement = MarksManagementScreen.default
export const StudentMarks = StudentMarksScreen.default
export const SubjectMarksReport = SubjectMarksReportScreen.default
export default MarksManagement
