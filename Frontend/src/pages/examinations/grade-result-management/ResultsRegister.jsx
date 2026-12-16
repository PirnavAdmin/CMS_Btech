import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiEye } from 'react-icons/fi'
import ExportMenu from '../../../components/ExportMenu'
import FilterPanel from '../../../components/FilterPanel'
import TablePagination, { PAGE_SIZE } from '../../../components/TablePagination'
import { getUserRole } from '../../../auth/auth'
import { call, list, rows, scoped } from '../../../services/scopedModulesService'
import { defaultBands, gradeFor } from '../../../utils/gradeResultModel'

const columns = [
  { key: 'studentName', label: 'Student' },
  { key: 'rollNumber', label: 'Roll Number' },
  { key: 'examName', label: 'Examination' },
  { key: 'academicYearName', label: 'Academic Year' },
  { key: 'marks', label: 'Marks' },
  { key: 'percentage', label: 'Percentage' },
  { key: 'overallGrade', label: 'Grade' },
  { key: 'resultStatus', label: 'Result' },
]
const emptyFilters = { student: '', exam: '', year: '' }

function optionsFor(records, idKey, nameKey) {
  const options = new Map(records.filter(row => row[idKey] && row[nameKey]).map(row => [String(row[idKey]), String(row[nameKey])]))
  return [...options].sort((left, right) => left[1].localeCompare(right[1]))
}

const resultKey = row => `${row.studentId}:${row.examId}`

async function loadLegacyRegister(collegeId) {
  const scope = { collegeId }
  const canReadMarks = ['admin', 'super_admin', 'staff', 'faculty'].includes(getUserRole())
  const [published, marks, exams, policies, grades] = await Promise.allSettled([
    list('results', scope),
    canReadMarks ? list('marks', { ...scope, workflowStatus: 'APPROVED' }) : [],
    canReadMarks ? list('exams', scope) : [],
    canReadMarks ? list('grade-policies', scope) : [],
    canReadMarks ? list('grades', scope) : [],
  ])
  if (published.status === 'rejected' && (!canReadMarks || marks.status === 'rejected' || exams.status === 'rejected')) throw published.reason

  const results = new Map()
  for (const sheet of published.value ?? []) {
    if (!scoped(sheet, scope) || String(sheet.status).toUpperCase() !== 'PUBLISHED' || !sheet.studentId || !sheet.examId) continue
    const subjects = Array.isArray(sheet.records) ? sheet.records : []
    const student = subjects[0]
    results.set(resultKey(sheet), {
      ...sheet,
      studentName: sheet.studentName || student?.studentName,
      rollNumber: sheet.rollNumber || student?.rollNumber,
      marksObtained: subjects.length ? subjects.reduce((sum, subject) => sum + Number(subject.totalMarks ?? 0), 0) : null,
      maximumMarks: subjects.length ? subjects.reduce((sum, subject) => sum + Number(subject.maximumMarks ?? 0), 0) : null,
      resultStatus: subjects.some(subject => ['FAIL', 'ABSENT'].includes(String(subject.status).toUpperCase())) ? 'Failed' : 'Published',
    })
  }

  const examsById = new Map((exams.value ?? []).filter(exam => scoped(exam, scope)).map(exam => [String(exam.examId), exam]))
  const policiesByYear = new Map((policies.value ?? []).filter(policy => scoped(policy, scope)).map(policy => [String(policy.academicYearId), policy.bands]))
  const collegeGrades = (grades.value ?? []).filter(rule => scoped(rule, scope) && rule.gradeCode &&
    [1, '1', true].includes(rule.status) && rule.minPercentage != null && rule.maxPercentage != null)
    .sort((left, right) => Number(right.minPercentage) - Number(left.minPercentage) || Number(left.gradeId) - Number(right.gradeId))

  for (const mark of marks.value ?? []) {
    const exam = examsById.get(String(mark.examId))
    if (!exam || !mark.studentId || !scoped(mark, scope) || String(mark.workflowStatus).toUpperCase() !== 'APPROVED') continue
    const key = resultKey(mark)
    const current = results.get(key)
    if (current && !current.approvedPreview) continue
    const marksObtained = (current?.marksObtained ?? 0) + Number(mark.marksObtained ?? 0)
    const maximumMarks = (current?.maximumMarks ?? 0) + Number(mark.maxMarks ?? 0)
    const percentage = maximumMarks > 0 ? Number((marksObtained * 100 / maximumMarks).toFixed(2)) : null
    results.set(key, {
      studentId: mark.studentId,
      studentName: mark.studentName,
      rollNumber: mark.studentCode,
      examId: exam.examId,
      examName: exam.examName,
      academicYearId: exam.academicYearId,
      academicYearName: exam.academicYearName || exam.academicYear,
      marksObtained, maximumMarks, percentage,
      approvedPreview: true,
      resultStatus: 'Approved marks',
    })
  }
  return [...results.values()].map(result => {
    if (!result.approvedPreview || result.percentage == null) return result
    const bands = policiesByYear.get(String(result.academicYearId))
    const policyGrade = Array.isArray(bands) ? gradeFor(result.percentage, bands)?.grade : null
    const collegeGrade = collegeGrades.find(rule => result.percentage >= Number(rule.minPercentage) && result.percentage <= Number(rule.maxPercentage))?.gradeCode
    const configuredGrade = policyGrade || collegeGrade
    const overallGrade = configuredGrade || gradeFor(result.percentage, defaultBands)?.grade
    return { ...result, overallGrade, defaultGradePreview: Boolean(overallGrade && !configuredGrade) }
  }).sort((left, right) => Number(right.examId) - Number(left.examId) || Number(left.studentId) - Number(right.studentId))
}

export default function ResultsRegister({ collegeId, collegeLoading }) {
  const [request, setRequest] = useState(null)
  const [filters, setFilters] = useState(emptyFilters)
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const scopeKey = String(collegeId || '')
  const current = request?.scopeKey === scopeKey && request.attempt === attempt ? request : null
  const records = current?.records || []
  const loading = collegeLoading || Boolean(collegeId && !current)

  useEffect(() => {
    if (!collegeId || collegeLoading) return
    const controller = new AbortController()
    call('results/register', { query: { collegeId }, signal: controller.signal, silentStatuses: [404, 405, 501] })
      .then(response => {
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, records: rows(response) })
      })
      .catch(async error => {
        if (controller.signal.aborted) return
        if (![404, 405, 501].includes(error.status)) throw error
        const records = await loadLegacyRegister(collegeId)
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, records, legacy: true })
      })
      .catch(error => {
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, error: error.message || 'Unable to load results.' })
      })
    return () => controller.abort()
  }, [attempt, collegeId, collegeLoading, scopeKey])

  const query = filters.student.trim().toLowerCase()
  const examOptions = optionsFor(records.filter(record => !filters.year || String(record.academicYearId) === filters.year), 'examId', 'examName')
  const yearOptions = optionsFor(records, 'academicYearId', 'academicYearName')
  const filtered = records.filter(record =>
    (!query || `${record.studentName ?? ''} ${record.rollNumber ?? ''}`.toLowerCase().includes(query)) &&
    (!filters.exam || String(record.examId) === filters.exam) &&
    (!filters.year || String(record.academicYearId) === filters.year))
    .map(record => ({
      ...record,
      marks: `${record.marksObtained ?? '—'} / ${record.maximumMarks ?? '—'}`,
      percentage: record.percentage == null ? '—' : `${record.percentage}%`,
    }))
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const activePage = Math.min(page, totalPages || 1)
  const start = (activePage - 1) * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)
  const activeCount = Number(Boolean(query)) + Number(Boolean(filters.exam)) + Number(Boolean(filters.year))

  const changeFilter = (key, value) => {
    setFilters(previous => ({ ...previous, [key]: value, ...(key === 'year' ? { exam: '' } : {}) }))
    setPage(1)
  }

  return <section className="ser-result-card ser-register" aria-labelledby="ser-register-title">
    <FilterPanel
      className="ser-subject-toolbar"
      heading={<h2 id="ser-register-title">Examination results</h2>}
      search={null}
      active={activeCount > 0}
      activeCount={activeCount}
      onClear={() => { setFilters(emptyFilters); setPage(1) }}
      renderActions={(toggle, clear) => <div className="ser-table-tools">
        {clear}{toggle}
        <ExportMenu title="Examination results" filename="examination-results" rows={filtered.map(record => record.defaultGradePreview
          ? { ...record, overallGrade: `${record.overallGrade} (default scale preview)` } : record)} columns={columns} loading={loading} />
      </div>}
      filters={<div className="ser-subject-filters">
        <label className="ser-search-field">Student name or roll number<input type="search" value={filters.student} onChange={event => changeFilter('student', event.target.value)} /></label>
        <label className="ser-search-field">Examination<select value={filters.exam} onChange={event => changeFilter('exam', event.target.value)}>
          <option value="">All examinations</option>{examOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="ser-search-field">Academic year<select value={filters.year} onChange={event => changeFilter('year', event.target.value)}>
          <option value="">All academic years</option>{yearOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
      </div>}
    />
    {loading ? <p className="ser-loading" role="status">Loading examination results…</p>
      : current?.error ? <p className="ser-error" role="alert">{current.error} <button type="button" className="ser-secondary-button" onClick={() => setAttempt(value => value + 1)}>Retry</button></p>
      : !collegeId ? <p className="ser-loading">Select a college to view results.</p>
      : <>
        {current?.legacy && <p className="ser-loading" role="status">Grades for approved marks are previews.{filtered.some(record => record.defaultGradePreview) && ' Where no configured grade matches, the preview uses the default 10-point scale.'}</p>}
        <div className="ser-table-wrap"><table className="ser-table">
          <thead><tr>{columns.map(column => <th scope="col" key={column.key}>{column.label}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{visible.map(record => <tr key={`${record.studentId}:${record.examId}`}>
            {columns.map(({ key, label }) => <td key={key} data-label={label}>
              {key === 'overallGrade' && record.defaultGradePreview ? `${record.overallGrade} (default preview)` : record[key] ?? '—'}
            </td>)}
            <td data-label="Actions"><Link className="ser-secondary-button" aria-label={`View result for ${record.studentName}, ${record.examName}`} to={`/results?${new URLSearchParams({ examId: record.examId, studentId: record.studentId, academicYearId: record.academicYearId ?? '', view: record.approvedPreview ? 'approved' : 'official' })}`}><FiEye aria-hidden="true" /> View</Link></td>
          </tr>)}{!visible.length && <tr><td className="ser-empty-table" colSpan={columns.length + 1}>{records.length ? 'No results match the selected filters.' : 'No examination results are available for this college.'}</td></tr>}</tbody>
        </table></div>
        {filtered.length > 0 && <footer className="ser-register-pagination">
          <span>Showing {start + 1}–{start + visible.length} of {filtered.length}</span>
          {totalPages > 1 && <TablePagination currentPage={activePage} totalPages={totalPages} onPageChange={setPage} />}
        </footer>}
      </>}
  </section>
}
