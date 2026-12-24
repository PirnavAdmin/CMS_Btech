import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiEye, FiFileText, FiSearch } from 'react-icons/fi'
import CompactSummary from '../../../components/CompactSummary'
import ExportMenu from '../../../components/ExportMenu'
import FilterPanel from '../../../components/FilterPanel'
import StatusBadge from '../../../components/StatusBadge'
import TablePagination, { PAGE_SIZE } from '../../../components/TablePagination'
import { getUserRole } from '../../../auth/auth'
import { call, list, rows, scoped } from '../../../services/scopedModulesService'
import { defaultBands, gradeFor } from '../../../utils/gradeResultModel'

const columns = [
  { key: 'studentName', label: 'Student' },
  { key: 'rollNumber', label: 'Roll Number' },
  { key: 'examName', label: 'Examination' },
  { key: 'academicYearName', label: 'Academic Year' },
  { key: 'marks', label: 'Marks', align: 'numeric' },
  { key: 'percentage', label: 'Percentage', align: 'numeric' },
  { key: 'overallGrade', label: 'Grade', align: 'center' },
  { key: 'resultStatus', label: 'Result' },
]
const exportColumns = columns.map(({ key, label }) => ({ label, value: key }))
const emptyFilters = { student: '', exam: '', year: '', status: '' }

function optionsFor(records, idKey, nameKey) {
  const options = new Map(records.filter(row => row[idKey] && row[nameKey]).map(row => [String(row[idKey]), String(row[nameKey])]))
  return [...options].sort((left, right) => left[1].localeCompare(right[1]))
}

const resultKey = row => `${row.studentId}:${row.examId}`
const statusKey = status => String(status ?? '').trim().toLowerCase()
const statusTones = { 'approved marks': 'info', published: 'info', withheld: 'warning' }
const gradableStatuses = new Set(['passed', 'pass', 'failed', 'fail', 'published', 'approved marks'])

function resultCell(record, key) {
  switch (key) {
    case 'rollNumber':
      return <span className="ser-register-roll">{record.rollNumber || '—'}</span>
    case 'marks':
      return <><strong>{record.marksObtained ?? '—'}</strong><span className="ser-register-marks-max"> / {record.maximumMarks ?? '—'}</span></>
    case 'percentage':
      return <span className="ser-register-score">
        {record.score !== null && <span className="ser-register-score-track" aria-hidden="true">
          <span style={{ width: `${record.score}%` }} />
        </span>}
        <span>{record.percentage}</span>
      </span>
    case 'overallGrade':
      return record.overallGrade ? <span className="ser-register-grade" title={gradeDescription(record)}>{record.overallGrade}</span> : '—'
    case 'resultStatus':
      return record.resultStatus ? <StatusBadge value={record.resultStatus} tone={statusTones[statusKey(record.resultStatus)]} /> : '—'
    default:
      return record[key] ?? '—'
  }
}

function gradeDescription(record) {
  if (record.defaultGradePreview) return 'Estimated using the default 10-point grading scale'
  if (record.gradePreview) return 'Estimated using the configured grading scale'
}

function needsGrade(record) {
  const percentage = Number(record.percentage)
  return !record.overallGrade?.trim() && String(record.percentage ?? '').trim() !== '' &&
    percentage >= 0 && percentage <= 100 && gradableStatuses.has(statusKey(record.resultStatus))
}

function fillMissingGrades(records, scope, policies, collegeGrades = []) {
  const policiesByYear = new Map(policies.filter(policy => scoped(policy, scope) && Array.isArray(policy.bands))
    .map(policy => [String(policy.academicYearId), policy.bands]))
  return records.map(record => {
    if (!needsGrade(record)) return record
    const percentage = Number(record.percentage)
    const bands = policiesByYear.get(String(record.academicYearId)) ?? []
    const policyGrade = gradeFor(percentage, bands)?.grade
    const collegeGrade = collegeGrades.find(rule => percentage >= Number(rule.minPercentage) && percentage <= Number(rule.maxPercentage))?.gradeCode
    const configuredGrade = policyGrade || collegeGrade
    const overallGrade = configuredGrade || gradeFor(percentage, defaultBands)?.grade
    return overallGrade ? { ...record, overallGrade, gradePreview: true, defaultGradePreview: !configuredGrade } : record
  })
}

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
  return fillMissingGrades([...results.values()], scope, policies.value ?? [], collegeGrades)
    .sort((left, right) => Number(right.examId) - Number(left.examId) || Number(left.studentId) - Number(right.studentId))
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
      .then(async response => {
        const records = rows(response)
        const scope = { collegeId }
        const policies = !controller.signal.aborted && records.some(needsGrade)
          ? await list('grade-policies', scope).catch(() => []) : []
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, records: fillMissingGrades(records, scope, policies) })
      })
      .catch(async error => {
        if (controller.signal.aborted) return
        if (![404, 405, 501].includes(error.status)) throw error
        const records = await loadLegacyRegister(collegeId)
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, records })
      })
      .catch(error => {
        if (!controller.signal.aborted) setRequest({ scopeKey, attempt, error: error.message || 'Unable to load results.' })
      })
    return () => controller.abort()
  }, [attempt, collegeId, collegeLoading, scopeKey])

  const query = filters.student.trim().toLowerCase()
  const examOptions = optionsFor(records.filter(record => !filters.year || String(record.academicYearId) === filters.year), 'examId', 'examName')
  const yearOptions = optionsFor(records, 'academicYearId', 'academicYearName')
  const statusOptions = optionsFor(records, 'resultStatus', 'resultStatus')
  const filtered = records.filter(record =>
    (!query || `${record.studentName ?? ''} ${record.rollNumber ?? ''}`.toLowerCase().includes(query)) &&
    (!filters.exam || String(record.examId) === filters.exam) &&
    (!filters.year || String(record.academicYearId) === filters.year) &&
    (!filters.status || record.resultStatus === filters.status))
    .map(record => ({
      ...record,
      marks: `${record.marksObtained ?? '—'} / ${record.maximumMarks ?? '—'}`,
      percentage: record.percentage == null ? '—' : `${record.percentage}%`,
      score: record.percentage != null && record.percentage >= 0 && record.percentage <= 100 ? Number(record.percentage) : null,
      overallGrade: record.overallGrade?.trim() || null,
    }))
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const activePage = Math.min(page, totalPages || 1)
  const start = (activePage - 1) * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)
  const activeCount = [query, filters.exam, filters.year, filters.status].filter(Boolean).length
  const summary = [
    { label: activeCount ? 'Matching results' : 'Results', value: filtered.length, active: !activeCount, onClick: () => { setFilters(emptyFilters); setPage(1) } },
    { label: 'Passed', value: filtered.filter(record => ['passed', 'pass'].includes(statusKey(record.resultStatus))).length, tone: 'completed', active: ['passed', 'pass'].includes(statusKey(filters.status)), onClick: () => { const status = statusOptions.find(([id]) => ['passed', 'pass'].includes(statusKey(id)))?.[0] || 'Passed'; setFilters({ ...emptyFilters, status }); setPage(1) } },
    { label: 'Failed', value: filtered.filter(record => ['failed', 'fail'].includes(statusKey(record.resultStatus))).length, tone: 'warning', active: ['failed', 'fail'].includes(statusKey(filters.status)), onClick: () => { const status = statusOptions.find(([id]) => ['failed', 'fail'].includes(statusKey(id)))?.[0] || 'Failed'; setFilters({ ...emptyFilters, status }); setPage(1) } },
  ]

  const changeFilter = (key, value) => {
    setFilters(previous => ({ ...previous, [key]: value, ...(key === 'year' ? { exam: '' } : {}) }))
    setPage(1)
  }

  return <section className="ser-result-card ser-register" aria-labelledby="ser-register-title">
    <header className="ser-register-heading">
      <h2 id="ser-register-title"><span><FiFileText aria-hidden="true" /></span>Examination results</h2>
      {current?.records && <CompactSummary items={summary} label="Results summary" />}
    </header>
    <FilterPanel
      className="ser-subject-toolbar"
      search={<label className="ser-register-search"><FiSearch aria-hidden="true" /><input type="search"
        aria-label="Student name or roll number" placeholder="Search by student name or roll number"
        value={filters.student} onChange={event => changeFilter('student', event.target.value)} /></label>}
      active={activeCount > 0}
      activeCount={activeCount}
      onClear={() => { setFilters(emptyFilters); setPage(1) }}
      renderActions={(toggle, clear) => <div className="ser-table-tools">
        {clear}{toggle}
        <ExportMenu title="Examination results" filename="examination-results" scope="All matching results"
          rows={filtered.map(record => record.defaultGradePreview
            ? { ...record, overallGrade: `${record.overallGrade} (default scale preview)` }
            : record.gradePreview && !record.approvedPreview ? { ...record, overallGrade: `${record.overallGrade} (preview)` } : record)}
          columns={exportColumns} loading={loading} />
      </div>}
      filters={<div className="ser-subject-filters">
        <label className="ser-search-field">Academic year<select value={filters.year} onChange={event => changeFilter('year', event.target.value)}>
          <option value="">All academic years</option>{yearOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="ser-search-field">Examination<select value={filters.exam} onChange={event => changeFilter('exam', event.target.value)}>
          <option value="">All examinations</option>{examOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="ser-search-field">Result status<select value={filters.status} onChange={event => changeFilter('status', event.target.value)}>
          <option value="">All statuses</option>{statusOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
      </div>}
    />
    {loading ? <p className="ser-register-state" role="status"><span className="ser-spinner" aria-hidden="true" />Loading examination results…</p>
      : current?.error ? <p className="ser-error" role="alert">{current.error} <button type="button" className="ser-secondary-button" onClick={() => setAttempt(value => value + 1)}>Retry</button></p>
      : !collegeId ? <p className="ser-register-state">Select a college to view results.</p>
      : <>
        {!visible.length ? <p className="ser-register-state" role="status">
          {records.length ? 'No results match the selected filters.' : 'No examination results are available for this college.'}
        </p> : <div className="ser-table-wrap ser-register-table-wrap" role="region" aria-label="Examination results table" tabIndex={0}><table className="ser-table ser-register-table">
          <thead><tr>{columns.map(({ key, label, align }) => <th scope="col" key={key} className={align && `ser-register-${align}`}>{label}</th>)}<th scope="col" className="ser-register-action">Actions</th></tr></thead>
          <tbody>{visible.map(record => <tr key={`${record.studentId}:${record.examId}`}>
            {columns.map(({ key, label, align }) => key === 'studentName'
              ? <th scope="row" key={key} data-label={label}>{record.studentName || '—'}</th>
              : <td key={key} data-label={label} className={align && `ser-register-${align}`}
                aria-description={key === 'overallGrade' ? gradeDescription(record) : undefined}>
                {resultCell(record, key)}
            </td>)}
            <td data-label="Actions" className="ser-register-action"><Link className="erp-btn erp-btn--secondary" aria-label={`View result for ${record.studentName}, ${record.examName}`} to={`/results?${new URLSearchParams({ examId: record.examId, studentId: record.studentId, academicYearId: record.academicYearId ?? '', view: record.approvedPreview ? 'approved' : 'official' })}`}><FiEye aria-hidden="true" /> View</Link></td>
          </tr>)}</tbody>
        </table></div>}
        {filtered.length > 0 && <footer className="ser-register-pagination">
          <span role="status">Showing {start + 1}–{start + visible.length} of {filtered.length}</span>
          {totalPages > 1 && <TablePagination currentPage={activePage} totalPages={totalPages} onPageChange={setPage} />}
        </footer>}
      </>}
  </section>
}
