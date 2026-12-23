import { Building2, MapPin } from 'lucide-react'
import { ProjectSelect } from './SearchableSelect'
import { useId, useState, useMemo } from 'react'
import SearchableSelect from './SearchableSelect'
import { useAcademic } from '../context/AcademicContext'
import { normalizeAcademicYear } from '../utils/academicYearUtils'
import './AcademicContextSelect.css'

export function HeaderInstitutionSelectors() {
  const { campusModeActive } = useAcademic()
  return <div className="dashboard-header__context-selectors" role="group" aria-label="Institution and campus">
    <AcademicContextSelect kind="college" compact />
    {campusModeActive && <AcademicContextSelect kind="campus" compact />}
  </div>
}

export default function AcademicContextSelect({ kind, compact = false, activeOnly = false }) {
  const context = useAcademic()
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const statusId = useId()
  const isCollege = kind === 'college'
  const isCampus = kind === 'campus'
  const label = isCollege ? 'College' : isCampus ? 'Campus' : 'Academic year'
  const sourceItems = isCollege
    ? (context.activeColleges || [])
    : isCampus
      ? (context.activeCampuses || [])
      : (context.academicYears || [])
  const rawItems = !isCollege && !isCampus && activeOnly
    ? sourceItems.map(normalizeAcademicYear).filter(item => item.status === 'ACTIVE')
    : sourceItems
  const idOf = item => {
    const id = item.id ?? (isCollege ? item.collegeId : isCampus ? item.campusId : item.academicYearId)
    return id == null ? '' : String(id)
  }
  const nameOf = item => {
    const raw = item.name || item.campusName || item.collegeName || item.academicYearName || label
    return isCampus && raw === raw.toLowerCase()
      ? raw.replace(/\b\w/g, ch => ch.toUpperCase())
      : raw
  }

  const items = useMemo(() => {
    const seen = new Set()
    return (rawItems || []).filter(item => {
      const id = idOf(item)
      if (!id || seen.has(id)) return false
      seen.add(id)
      return true
    })
  }, [rawItems, isCollege, isCampus])

  const value = isCollege ? context.selectedCollegeId : isCampus ? context.selectedCampusId : context.selectedAcademicYearId
  const selected = items.find(item => idOf(item) === String(value))
  const disabled = context.loading || applying || !items.length || (!compact && isCollege && Boolean(selected) && items.length === 1)
  const selectedLabel = selected
    ? nameOf(selected)
    : context.loading
      ? 'Loading...'
      : context.error
        ? `${label} unavailable`
        : isCampus && !context.selectedCollegeId
          ? 'Select college first'
          : `Select ${label.toLowerCase()}`

  const change = async event => {
    const next = event.target.value
    if (!next || next === String(value)) return
    setApplying(true)
    setError('')
    try {
      if (isCampus) {
        await context.selectCampus?.(next)
      } else {
        await context.applyAcademicContext(
          isCollege ? next : context.selectedCollegeId,
          isCollege ? context.selectedAcademicYearId : next,
        )
      }
    } catch (cause) {
      setError(cause.message || `Unable to change ${label.toLowerCase()}.`)
    } finally {
      setApplying(false)
    }
  }

  const searchPlaceholder = isCollege ? 'Search colleges...' : isCampus ? 'Search campuses...' : 'Search academic years...'
  const unavailableTitle = isCollege ? 'College selection unavailable' : isCampus ? 'Campus selection unavailable' : 'Academic year unavailable'
  const emptyText = isCampus
    ? 'No active campuses available.'
    : !isCollege && activeOnly
      ? 'No active academic years available.'
      : `No ${isCollege ? 'colleges' : 'academic years'} available.`
  const inlineStatus = compact && (isCollege || isCampus)
  const unavailable = !context.loading && !context.error && !items.length
  const updating = inlineStatus && applying
  const compactLabel = updating ? 'Updating…'
    : inlineStatus && unavailable && (!isCampus || context.selectedCollegeId)
      ? (isCampus ? 'No active campuses' : 'No colleges available')
      : selectedLabel

  if (compact && isCampus && items.length < 2) return null
  if (compact && isCollege && items.length === 1) {
    const collegeName = nameOf(items[0])
    return <div className="workspace-context-select workspace-context-select--college workspace-context-select--compact">
      <div className="dashboard-header__college-name" title={collegeName}>
        <Building2 size={14} aria-hidden="true" />
        <span>{collegeName}</span>
      </div>
    </div>
  }

  return <div className={`workspace-context-select workspace-context-select--${kind}${compact ? ' workspace-context-select--compact' : ''}${disabled ? ' is-disabled' : ''}${error || context.error ? ' has-notice' : ''}`}>
    {compact ? <SearchableSelect
      label={`Change ${label.toLowerCase()}`}
      value={updating ? '' : value || ''}
      options={items.map(item => ({ value: idOf(item), label: nameOf(item) }))}
      onChange={next => change({ target: { value: next } })}
      placeholder={compactLabel}
      disabled={disabled}
      searchPlaceholder={searchPlaceholder}
      menuClassName={`workspace-context-menu workspace-context-menu--${kind}`}
      triggerIcon={isCollege ? <Building2 size={14} /> : isCampus ? <MapPin size={14} /> : null}
      triggerProps={{
        title: compactLabel,
        'aria-describedby': inlineStatus ? statusId : undefined,
        'aria-busy': updating || undefined,
      }}
    /> : <label>
      <span>{label}</span>
      <ProjectSelect title={selectedLabel} aria-label={`Change ${label.toLowerCase()}`} value={value || ''} onChange={change} disabled={disabled}>
        <option value="" disabled hidden>{`Select ${label.toLowerCase()}`}</option>
        {items.map(item => <option key={idOf(item)} value={idOf(item)}>{nameOf(item)}</option>)}
      </ProjectSelect>
    </label>}
    {(error || context.error) && <details className="workspace-context-select__notice">
      <summary aria-label={`${label} selection help`} title={error || context.error}>!</summary>
      <div role="alert"><strong>{unavailableTitle}</strong><p>{error || context.error}</p></div>
    </details>}
    {inlineStatus ? <span className="sr-only" id={statusId} role="status">{compactLabel}</span> : <>
      {unavailable && <small>{emptyText}</small>}
      {applying && <small role="status">Updating...</small>}
    </>}
  </div>
}
