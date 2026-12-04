import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiLayers, FiRefreshCw, FiUsers } from 'react-icons/fi'
import ViewDialog from '../../components/ViewDialog'
import { ProjectSelect } from '../../components/SearchableSelect'
import { sectionAllocationApi } from '../../api/apiEndpoints'
import { showError, showSuccess } from '../../utils/toast'

const apiMessage = (error, fallback) => {
  if (error?.status >= 500) {
    return error.correlationId ? `${fallback} Reference ${error.correlationId}.` : fallback
  }
  return error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback
}

export default function AutoAllocateModal({
  courses = [],
  branches = [],
  years = [],
  semesters = [],
  selectedCollegeId,
  selectedAcademicYearId,
  onClose,
  onAllocated,
}) {
  const [academicYearId, setAcademicYearId] = useState(
    () => String(selectedAcademicYearId || years[0]?.id || ''),
  )
  const [courseId, setCourseId] = useState(() => String(courses[0]?.id || ''))
  const [branchId, setBranchId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [sortBy, setSortBy] = useState('surname')
  const [rollPrefix, setRollPrefix] = useState('')
  const [allowPartial, setAllowPartial] = useState(false)

  const [previewResult, setPreviewResult] = useState(null)
  const previewRequest = useRef(0)
  const [loading, setLoading] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [error, setError] = useState('')

  const courseBranches = useMemo(
    () => branches.filter((b) => !courseId || String(b.courseId) === String(courseId)),
    [branches, courseId],
  )

  useEffect(() => {
    if (!courseBranches.some((b) => String(b.id) === String(branchId))) {
      setBranchId(courseBranches[0]?.id ? String(courseBranches[0].id) : '')
    }
  }, [courseBranches, branchId])

  const filteredSemesters = useMemo(
    () =>
      semesters.filter(
        (s) =>
          (!branchId || String(s.branchId) === String(branchId)) &&
          (!academicYearId || !s.academicYearId || String(s.academicYearId) === String(academicYearId)),
      ),
    [semesters, branchId, academicYearId],
  )

  const previewKey = JSON.stringify([selectedCollegeId, academicYearId, courseId, branchId, semesterId, sortBy, rollPrefix.trim(), allowPartial])
  const preview = previewResult?.key === previewKey ? previewResult.data : null

  const loadPreview = useCallback(async () => {
    const request = ++previewRequest.current
    setPreviewResult(null)
    setError('')
    if (!academicYearId || !courseId || !branchId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await sectionAllocationApi.previewAutoAllocate({
        collegeId: selectedCollegeId || undefined,
        academicYearId: Number(academicYearId),
        courseId: Number(courseId),
        branchId: Number(branchId),
        semesterId: semesterId ? Number(semesterId) : undefined,
        sortBy,
        rollPrefix: rollPrefix.trim() || undefined,
        allowPartial,
      })
      if (request === previewRequest.current) setPreviewResult({ key: previewKey, data })
    } catch (err) {
      if (request === previewRequest.current) {
        setError(apiMessage(err, 'Unable to calculate the allocation preview. Try Preview again.'))
      }
    } finally {
      if (request === previewRequest.current) setLoading(false)
    }
  }, [academicYearId, courseId, branchId, semesterId, sortBy, rollPrefix, allowPartial, selectedCollegeId, previewKey])

  useEffect(() => {
    const timer = window.setTimeout(loadPreview, 250)
    return () => {
      window.clearTimeout(timer)
      previewRequest.current++
    }
  }, [loadPreview])

  const handleConfirm = async () => {
    if (executing || !preview?.canExecute) return
    setExecuting(true)
    setError('')
    try {
      const result = await sectionAllocationApi.autoAllocate(
        {
          academicYearId: Number(academicYearId),
          courseId: Number(courseId),
          branchId: Number(branchId),
          semesterId: semesterId ? Number(semesterId) : null,
          sortBy,
          rollPrefix: rollPrefix.trim() || null,
          allowPartial,
        },
        selectedCollegeId || undefined,
      )
      showSuccess(
        `Allocated ${result?.allocatedCount ?? preview.allocations.length} student(s) with sequential roll numbers.`,
      )
      await onAllocated?.()
      onClose()
    } catch (err) {
      const msg = apiMessage(err, 'Batch allocation failed. No changes were saved.')
      setError(msg)
      showError(msg)
    } finally {
      setExecuting(false)
    }
  }

  return (
    <ViewDialog
      title="Auto-Allocate Sections & Roll Numbers"
      subtitle="Distribute intake students alphabetically across active sections and provision RollNo/RollNo logins"
      onClose={() => {
        if (!executing) onClose()
      }}
      busy={executing}
      showExport={false}
      hideFooter
      maxWidth="960px"
      className="section-auto-allocate-dialog"
    >
      <div className="section-auto-allocate-body">
        <div className="section-auto-filters">
          <label className="section-field">
            <span>Academic Year *</span>
            <ProjectSelect
              aria-label="Allocation Academic Year"
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
            >
              <option value="">Select Academic Year</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </ProjectSelect>
          </label>

          <label className="section-field">
            <span>Course *</span>
            <ProjectSelect
              aria-label="Allocation Course"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value)
                setSemesterId('')
              }}
            >
              <option value="">Select Course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </ProjectSelect>
          </label>

          <label className="section-field">
            <span>Branch *</span>
            <ProjectSelect
              aria-label="Allocation Branch"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value)
                setSemesterId('')
              }}
            >
              <option value="">Select Branch</option>
              {courseBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} {b.code ? `(${b.code})` : ''}
                </option>
              ))}
            </ProjectSelect>
          </label>

          <label className="section-field">
            <span>Semester (Optional)</span>
            <ProjectSelect
              aria-label="Allocation Semester"
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
            >
              <option value="">All Active Sections</option>
              {filteredSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </ProjectSelect>
          </label>

          <label className="section-field">
            <span>Alphabetical Sort Order</span>
            <ProjectSelect
              aria-label="Sort Order"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="surname">Surname (Last Name A–Z)</option>
              <option value="fullname">Full Name (First Name A–Z)</option>
            </ProjectSelect>
          </label>

          <label className="section-field">
            <span>Roll Number Prefix</span>
            <div className="section-prefix-row">
              <input
                type="text"
                aria-label="Roll Number Prefix"
                value={rollPrefix}
                onChange={(e) => setRollPrefix(e.target.value.toUpperCase())}
                placeholder={preview?.rollPrefix || 'Auto e.g. 26CSE'}
                maxLength={12}
              />
              <button
                type="button"
                className="section-secondary-btn"
                onClick={loadPreview}
                disabled={loading || executing}
                title="Refresh roll number preview"
              >
                <FiRefreshCw /> Preview
              </button>
            </div>
          </label>
        </div>

        <label className="section-partial-toggle">
          <input
            type="checkbox"
            checked={allowPartial}
            onChange={(e) => setAllowPartial(e.target.checked)}
          />
          <span>Allow partial batch allocation even if branch intake capacity is not yet full</span>
        </label>

        {error && (
          <div className="section-assignment-error" role="alert">
            <FiAlertCircle /> <span>{error}</span>
          </div>
        )}

        {loading && <p className="section-auto-loading">Calculating alphabetical batches & roll numbers...</p>}

        {preview && !loading && (
          <>
            <div className="section-auto-metrics">
              <div>
                <small>Branch Intake</small>
                <strong>
                  {preview.totalApprovedStudents} / {preview.branchIntake} Approved
                </strong>
                <span>{preview.isIntakeComplete ? 'Intake Full' : 'Intake In Progress'}</span>
              </div>
              <div>
                <small>Unassigned Eligible</small>
                <strong>{preview.eligibleUnassignedCount}</strong>
                <span>Already Allocated: {preview.alreadyAllocatedStudents}</span>
              </div>
              <div>
                <small>Roll Prefix</small>
                <strong>{preview.rollPrefix}</strong>
                <span>Sorted by {preview.sortBy === 'fullname' ? 'Full Name' : 'Surname'} A–Z</span>
              </div>
            </div>

            {preview.blockingReason && (
              <div className="section-assignment-warning" role="status">
                <FiAlertCircle /> <span>{preview.blockingReason}</span>
              </div>
            )}

            {preview.sections?.length > 0 && (
              <div className="section-auto-buckets">
                {preview.sections.map((bucket) => (
                  <div key={bucket.sectionId} className="section-auto-bucket-card">
                    <strong>
                      <FiLayers /> {bucket.sectionName}
                    </strong>
                    <span>
                      Current {bucket.previouslyAssigned} + New {bucket.proposedAssignments} / Cap {bucket.capacity}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="section-auto-table-wrap">
              <table className="section-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Student Name</th>
                    <th>Surname</th>
                    <th>Target Section</th>
                    <th>Generated Roll No (Login ID)</th>
                    <th>Initial Password Policy</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.allocations?.length ? (
                    preview.allocations.map((row, idx) => (
                      <tr key={row.studentId}>
                        <td>{idx + 1}</td>
                        <td>
                          <strong>{row.studentName}</strong>
                        </td>
                        <td>{row.surname || '—'}</td>
                        <td>
                          <span className="section-badge-pill">{row.targetSectionName}</span>
                        </td>
                        <td>
                          <code>{row.proposedRollNumber}</code>
                        </td>
                        <td>{row.initialPasswordPolicy}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '18px' }}>
                        No eligible unassigned students to preview.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <footer className="section-auto-footer">
          <div className="section-auto-footer-note">
            <FiUsers /> First-time login uses Roll Number as both Username and Initial Password, then forces password setup.
          </div>
          <div className="section-auto-footer-actions">
            <button type="button" className="section-back-button" disabled={executing} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="section-primary"
              disabled={!preview?.canExecute || executing || loading}
              onClick={handleConfirm}
            >
              <FiCheckCircle /> {executing ? 'Allocating...' : `Allocate ${preview?.allocations?.length || 0} Student(s)`}
            </button>
          </div>
        </footer>
      </div>
    </ViewDialog>
  )
}
