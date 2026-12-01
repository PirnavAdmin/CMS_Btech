import { useId, useState } from 'react'
import { ProjectSelect } from '../../components/SearchableSelect'
import { isCourseDepartment } from '../../utils/departmentType'

function optionsFor(sections, idField, nameField, label) {
  const options = new Map()
  for (const section of sections) {
    const id = section[idField]
    if (Number(id) > 0) options.set(String(id), section[nameField] || options.get(String(id)) || `${label} #${id}`)
  }
  return [...options].sort((a, b) => a[1].localeCompare(b[1]))
}

export default function LabSectionPicker({ candidates, selectedIds, setSelectedIds, busy }) {
  const filterId = useId()
  const [course, setCourse] = useState('')
  const [department, setDepartment] = useState('')
  const [branch, setBranch] = useState('')
  const courseSections = course ? candidates.filter(row => String(row.courseId) === course) : candidates
  const courseDepartmentSections = courseSections.filter(isCourseDepartment)
  const departmentSections = department
    ? courseDepartmentSections.filter(row => String(row.departmentId) === department)
    : courseSections
  const visibleSections = branch ? departmentSections.filter(row => String(row.branchId) === branch) : departmentSections
  const courses = optionsFor(candidates, 'courseId', 'courseName', 'Course')
  const departments = course ? optionsFor(courseDepartmentSections, 'departmentId', 'departmentName', 'Department') : []
  const branches = department ? optionsFor(departmentSections, 'branchId', 'branchName', 'Branch') : []
  const candidateIds = new Set(candidates.map(row => String(row.sectionId ?? row.id)))
  const missingIds = selectedIds.filter(id => !candidateIds.has(id))

  const updateSelection = (id, checked) => {
    setSelectedIds(ids => checked ? [...new Set([...ids, id])] : ids.filter(value => value !== id))
  }

  const filters = [
    { label: 'Course', value: course, options: courses, placeholder: 'All courses', onChange: value => {
      setCourse(value)
      setDepartment('')
      setBranch('')
    } },
    { label: 'Department', value: department, options: departments, placeholder: course ? 'All departments' : 'Select course first', onChange: value => {
      setDepartment(value)
      setBranch('')
    } },
    { label: 'Branch', value: branch, options: branches, placeholder: department ? 'All branches' : 'Select department first', onChange: setBranch },
  ]

  return <fieldset className="rooms-lab-section-picker" disabled={busy}>
    <legend>Eligible laboratory sections ({selectedIds.length} selected)</legend>
    <div className="rooms-lab-section-filters">
      {filters.map(({ label, value, options, placeholder, onChange }) => {
        const id = `${filterId}-${label.toLowerCase()}`
        return <div className="rooms-form-group" key={label}>
          <label htmlFor={id}>{label}</label>
          <ProjectSelect id={id} aria-label={label} className="rooms-select" value={value} disabled={busy || !options.length} onChange={event => onChange(event.target.value)}>
            <option value="">{placeholder}</option>
            {options.map(([optionId, name]) => <option key={optionId} value={optionId}>{name}</option>)}
          </ProjectSelect>
        </div>
      })}
    </div>
    <div className="rooms-lab-section-list">
      {!visibleSections.length && <p>No eligible sections match these filters.</p>}
      {visibleSections.map(section => {
        const id = String(section.sectionId ?? section.id)
        const label = [section.sectionName || section.name, section.sectionCode || section.code, section.branchName || section.branch, section.semesterName || section.semester].filter(Boolean).join(' · ')
        return <label key={id}>
          <input type="checkbox" checked={selectedIds.includes(id)} onChange={event => updateSelection(id, event.target.checked)} />
          {label}
        </label>
      })}
      {missingIds.map(id => <label key={id}>
        <input type="checkbox" checked onChange={() => updateSelection(id, false)} />
        Existing section #{id} (uncheck to remove)
      </label>)}
    </div>
    <small>Selections across filters are saved together. Clear all selections to remove lab eligibility.</small>
  </fieldset>
}
