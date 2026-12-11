import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiAlertTriangle, FiAward, FiBriefcase, FiCalendar, FiCheck, FiCheckCircle, FiChevronRight, FiClipboard, FiClock, FiDownload, FiEdit2, FiEye, FiFileText, FiHome, FiInfo, FiMail, FiMapPin, FiMoon, FiPhone, FiShare2, FiShield, FiSun, FiUser, FiUsers, FiX } from 'react-icons/fi'
import { STAFF_PROFILE } from './staffSampleData.js'
import './staff-portal.css'
import { getStaffEmployeeIdentity } from './staffPortalConfig.js'
import { formatEmployeeShift } from './staffLocalAttendanceService.js'
import { useStaffCollegeInfo } from './StaffPortalLayout.jsx'

const displayInfo = value => String(value ?? '').trim() || 'Not available'
const hasDisplayValue = value => value !== undefined && value !== null && String(value).trim() !== ''

const normalizeShiftTime = value => {
  if (typeof value !== 'string' || !value.trim()) return ''
  const raw = value.trim()
  if (/\b(am|pm)\b/i.test(raw)) return raw
  const match = raw.match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return raw
  const hour = Number(match[1])
  const period = hour >= 12 ? 'PM' : 'AM'
  return `${String(hour % 12 || 12).padStart(2, '0')}:${match[2]} ${period}`
}

const minutesOfShiftTime = value => {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2])
  if (minute > 59 || hour > 23) return null
  if (match[3]) hour = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0)
  return hour * 60 + minute
}

const validLocalDate = (year, month, day) => {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

function parseServiceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return validLocalDate(value.getFullYear(), value.getMonth() + 1, value.getDate())
  if (typeof value !== 'string' || !value.trim()) return null
  const text = value.trim()
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return validLocalDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const named = text.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/](\d{4})$/)
  if (named) {
    const monthNames = ['january','february','march','april','may','june','july','august','september','october','november','december']
    const month = monthNames.findIndex(name => name.startsWith(named[2].toLowerCase())) + 1
    return month ? validLocalDate(Number(named[3]), month, Number(named[1])) : null
  }
  return null
}

const daysInMonth = (year, monthIndex) => new Date(year, monthIndex + 1, 0).getDate()
const addMonthsClamped = (date, amount) => {
  const target = new Date(date.getFullYear(), date.getMonth() + amount, 1)
  return new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), daysInMonth(target.getFullYear(), target.getMonth())))
}
const addYearsClamped = (date, year) => new Date(year, date.getMonth(), Math.min(date.getDate(), daysInMonth(year, date.getMonth())))
const dateOrdinal = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
const dayDifference = (from, to) => dateOrdinal(to) - dateOrdinal(from)

function calculateServiceRecord(joinDate, today) {
  if (!joinDate || !today || Number.isNaN(joinDate.getTime()) || Number.isNaN(today.getTime())) return null
  if (joinDate > today) return null
  const elapsedDays = Math.max(0, dayDifference(joinDate, today))
  let years = Math.max(0, today.getFullYear() - joinDate.getFullYear())
  if (today < addYearsClamped(joinDate, joinDate.getFullYear() + years)) years = Math.max(0, years - 1)
  const yearAnchor = addYearsClamped(joinDate, joinDate.getFullYear() + years)
  let months = Math.max(0, (today.getFullYear() - yearAnchor.getFullYear()) * 12 + today.getMonth() - yearAnchor.getMonth())
  if (addMonthsClamped(yearAnchor, months) > today) months = Math.max(0, months - 1)
  const previousAnniversary = today >= addYearsClamped(joinDate, today.getFullYear())
    ? addYearsClamped(joinDate, today.getFullYear())
    : addYearsClamped(joinDate, today.getFullYear() - 1)
  const nextAnniversary = today <= addYearsClamped(joinDate, today.getFullYear())
    ? addYearsClamped(joinDate, today.getFullYear())
    : addYearsClamped(joinDate, today.getFullYear() + 1)
  return {
    years,
    months,
    totalDays: elapsedDays,
    daysUntilNextAnniversary: Math.max(0, dayDifference(today, nextAnniversary)),
    previousAnniversary,
    nextAnniversary,
    completedAnniversaries: years,
  }
}

export default function StaffProfile() {
  const { collegeName } = useStaffCollegeInfo()
  const identity = getStaffEmployeeIdentity()
  const profileData = { ...STAFF_PROFILE, name: identity.name || STAFF_PROFILE.name, employeeId: identity.employeeId || STAFF_PROFILE.employeeId, designation: identity.designation || STAFF_PROFILE.designation, department: identity.department || STAFF_PROFILE.department, joiningDate: identity.joiningDate || STAFF_PROFILE.joiningDate, email: identity.email || STAFF_PROFILE.email, shift: formatEmployeeShift(identity.shift || STAFF_PROFILE.shift) }
  const [serviceToday, setServiceToday] = useState(() => new Date())
  useEffect(() => {
    let midnightTimer
    const scheduleRefresh = () => {
      window.clearTimeout(midnightTimer)
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
      midnightTimer = window.setTimeout(() => {
        setServiceToday(new Date())
        scheduleRefresh()
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()))
    }
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') {
        setServiceToday(new Date())
        scheduleRefresh()
      }
    }
    scheduleRefresh()
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      window.clearTimeout(midnightTimer)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [])
  const todayDate = new Date(serviceToday.getFullYear(), serviceToday.getMonth(), serviceToday.getDate())
  const joiningDate = parseServiceDate(profileData.joiningDate)
  const serviceRecord = calculateServiceRecord(joiningDate, todayDate)
  const [activeInfoCard, setActiveInfoCard] = useState(null)
  const [isInfoClosing, setIsInfoClosing] = useState(false)
  const infoTriggerRef = useRef(null)
  const infoDialogRef = useRef(null)
  const infoCloseTimerRef = useRef(null)
  const overviewItems = [
    { label: 'Department', value: profileData.department, icon: FiBriefcase },
    { label: 'Designation', value: profileData.designation, icon: FiAward },
    { label: 'Employee ID', value: profileData.employeeId, icon: FiUser },
    { label: 'Employment Type', value: profileData.employmentType, icon: FiBriefcase },
  ]
  const rawShift = identity.shift
  const shiftSummary = typeof rawShift === 'string' ? rawShift : profileData.shift
  const parsedShift = shiftSummary.match(/^(.+?)\s*\((.+?)\s*[–-]\s*(.+?)\)$/)
  const shiftName = (rawShift && typeof rawShift === 'object' ? rawShift.name : '') || parsedShift?.[1] || (typeof rawShift === 'string' ? rawShift : '')
  const shiftStart = (rawShift && typeof rawShift === 'object' ? rawShift.start : '') || parsedShift?.[2] || ''
  const shiftEnd = (rawShift && typeof rawShift === 'object' ? rawShift.end : '') || parsedShift?.[3] || ''
  const shiftStartMinutes = minutesOfShiftTime(shiftStart)
  const shiftEndMinutes = minutesOfShiftTime(shiftEnd)
  const shiftDurationMinutes = shiftStartMinutes != null && shiftEndMinutes != null && shiftEndMinutes > shiftStartMinutes ? shiftEndMinutes - shiftStartMinutes : null
  const employmentType = displayInfo(profileData.employmentType)
  const fullOrPartTime = employmentType.match(/full[\s-]*time|part[\s-]*time/i)?.[0]
  const permanentOrContract = employmentType.match(/permanent|contract/i)?.[0]
  const departmentRecord = profileData.departmentDetails || profileData.departmentRecord || identity.departmentDetails || identity.departmentRecord || {}
  const departmentSections = [
    {
      title: 'Department Information',
      icon: FiBriefcase,
      fields: [
        ['Department Name', profileData.department],
        ['Department Code', profileData.departmentCode || departmentRecord.code || identity.departmentCode],
        ['Department Category', profileData.departmentCategory || departmentRecord.category || departmentRecord.departmentCategory || identity.departmentCategory],
        ['Department Status', profileData.departmentStatus || departmentRecord.status || identity.departmentStatus],
        ['Department Establishment Date', profileData.departmentEstablishmentDate || profileData.departmentEstablishedDate || departmentRecord.establishmentDate || departmentRecord.establishedDate || identity.departmentEstablishmentDate],
      ],
    },
  ]
  const designationSections = [
    {
      title: 'Designation Overview',
      icon: FiAward,
      fields: [
        ['Employee Designation', profileData.designation],
        ['Job Title', profileData.jobTitle || profileData.title || identity.jobTitle],
        ['Role Category', profileData.roleCategory || profileData.staffCategory || identity.roleCategory || identity.staffCategory],
        ['Designation Level', profileData.designationLevel || profileData.professionalLevel || identity.designationLevel || identity.professionalLevel],
        ['Employment Category', profileData.employmentCategory || profileData.employmentType || identity.employmentCategory],
        ['Staff Classification', profileData.staffClassification || profileData.staffCategory || identity.staffClassification || identity.staffCategory],
      ],
    },
    {
      title: 'Job Role Information',
      icon: FiBriefcase,
      fields: [
        ['Primary Job Role', profileData.jobRole || profileData.primaryJobRole || identity.jobRole || identity.primaryJobRole],
        ['Job Description', profileData.jobDescription || identity.jobDescription],
        ['Professional Category', profileData.professionalCategory || identity.professionalCategory],
        ['Assigned Functions', profileData.assignedFunctions || profileData.functions || identity.assignedFunctions],
        ['Role Status', profileData.roleStatus || identity.roleStatus],
      ],
    },
    {
      title: 'Responsibilities',
      icon: FiClipboard,
      fields: [
        ['Key Responsibilities', profileData.keyResponsibilities || profileData.responsibilities || identity.keyResponsibilities],
        ['Administrative Responsibilities', profileData.administrativeResponsibilities || identity.administrativeResponsibilities],
        ['Operational Duties', profileData.operationalDuties || identity.operationalDuties],
        ['Departmental Responsibilities', profileData.departmentalResponsibilities || identity.departmentalResponsibilities],
        ['Documentation Responsibilities', profileData.documentationResponsibilities || identity.documentationResponsibilities],
      ].filter(([, value]) => value != null && String(value).trim() !== ''),
    },
    {
      title: 'Reporting Hierarchy',
      icon: FiShare2,
      fields: [
        ['Reporting Officer', profileData.reportingOfficer || identity.reportingOfficer],
        ['Reporting Officer Designation', profileData.reportingOfficerDesignation || identity.reportingOfficerDesignation],
        ['Reporting Department', profileData.reportingDepartment || identity.reportingDepartment],
        ['Reporting Hierarchy', profileData.reportingHierarchy || identity.reportingHierarchy],
        ['Immediate Supervisor', profileData.immediateSupervisor || identity.immediateSupervisor || profileData.reportingOfficer || identity.reportingOfficer],
      ],
    },
    {
      title: 'Employee Assignment',
      icon: FiHome,
      fields: [
        ['Employee Name', profileData.fullName || profileData.name || identity.fullName || identity.name],
        ['Employee ID', profileData.employeeId || identity.employeeId],
        ['Assigned Department', profileData.department],
        ['Current Designation', profileData.designation],
        ['Joining Date', profileData.joiningDate || identity.joiningDate],
        ['Employment Status', profileData.employmentStatus || identity.employmentStatus || profileData.status],
      ],
    },
    {
      title: 'Employment Classification',
      icon: FiUsers,
      fields: [
        ['Full-Time / Part-Time', fullOrPartTime],
        ['Permanent / Contract', permanentOrContract],
        ['Employment Type', profileData.employmentType || identity.employmentType],
        ['Staff Category', profileData.staffCategory || identity.staffCategory],
      ],
    },
  ]
  const designationColumns = [
    [designationSections[0], designationSections[2], designationSections[4]],
    [designationSections[1], designationSections[3], designationSections[5]],
  ]
  const employeeStatusCards = [
    { label: 'Employee Record Status', value: profileData.recordStatus || profileData.employeeRecordStatus || identity.recordStatus, icon: FiShield },
    { label: 'Employee Category', value: profileData.employeeCategory || profileData.staffCategory || identity.employeeCategory || identity.staffCategory, icon: FiUsers },
    { label: 'Last Profile Update', value: profileData.profileUpdatedAt || profileData.updatedAt || identity.profileUpdatedAt || identity.updatedAt, icon: FiClock },
    { label: 'Email Verification Status', value: profileData.emailVerificationStatus ?? profileData.emailVerified ?? identity.emailVerificationStatus ?? identity.emailVerified, icon: FiMail },
  ]
  const employeeReferenceFields = [
    ['Department', profileData.department || identity.department],
    ['Designation', profileData.designation || identity.designation],
    ['Employment Type', profileData.employmentType || identity.employmentType],
    ['Joining Date', profileData.joiningDate || identity.joiningDate],
    ['Reporting Officer', profileData.reportingOfficer || identity.reportingOfficer],
  ]
  const scheduleTimeRange = shiftStart && shiftEnd
    ? `${normalizeShiftTime(shiftStart)} – ${normalizeShiftTime(shiftEnd)}`
    : ''
  const workScheduleFields = [
    ['Working Shift', shiftName],
    ['Shift Timing', scheduleTimeRange],
  ]
  const staffIdentityFields = [
    ['Employee ID', profileData.employeeId || identity.employeeId],
    ['Staff Category', profileData.staffCategory || profileData.employeeCategory || identity.staffCategory || identity.employeeCategory],
    ['Account ID', identity.userId || profileData.accountId || profileData.userId],
    ['Official Email', profileData.officialEmail || profileData.institutionalEmail || profileData.email || identity.email],
  ]
  const employeeProfileImage = profileData.profileImage || profileData.profilePhoto || profileData.photoUrl || profileData.avatarUrl || identity.profileImage || identity.profilePhoto || identity.photoUrl || identity.avatarUrl
  const infoDetails = {
    joiningDate: { title: 'Joining Date Details', icon: FiCalendar, rows: [
      ['Employee joining date', profileData.joiningDate],
      ['Employment start date', profileData.employmentStartDate || profileData.startDate],
    ] },
    workingShift: { title: 'Working Shift Details', icon: FiClock, rows: [
      ['Shift name', shiftName], ['Shift start time', normalizeShiftTime(shiftStart)], ['Shift end time', normalizeShiftTime(shiftEnd)],
      ['Working hours', shiftDurationMinutes != null ? `${Math.floor(shiftDurationMinutes / 60)} hours${shiftDurationMinutes % 60 ? ` ${shiftDurationMinutes % 60} minutes` : ''}` : ''],
      ['Working days', rawShift?.workingDays || rawShift?.days || profileData.workingDays || identity.workingDays],
      ['Break duration', rawShift?.breakDuration || profileData.breakDuration || identity.breakDuration],
      ['Shift status', rawShift?.status || profileData.shiftStatus || identity.shiftStatus],
    ] },
    department: { title: 'Department Details', icon: FiBriefcase, rows: [
      ['Department name', profileData.department], ['Institutional information', profileData.departmentInformation || profileData.departmentInfo || identity.departmentInformation], ['Description', profileData.departmentDescription || identity.departmentDescription],
    ] },
    designation: { title: 'Designation Details', icon: FiAward, rows: [
      ['Employee designation', profileData.designation], ['Job role', profileData.jobRole || identity.jobRole], ['Reporting information', profileData.reportingOfficer || identity.reportingOfficer],
    ] },
    employeeId: { title: 'Employee Identification', icon: FiUser, rows: [
      ['Employee ID', profileData.employeeId], ['Account ID', identity.userId], ['Email', profileData.email],
    ] },
    employmentType: { title: 'Employment Details', icon: FiBriefcase, rows: [
      ['Employment type', profileData.employmentType], ['Full-time / Part-time', fullOrPartTime], ['Permanent / Contract', permanentOrContract],
    ] },
  }
  const openInfoCard = (key, event) => {
    window.clearTimeout(infoCloseTimerRef.current)
    setIsInfoClosing(false)
    infoTriggerRef.current = event.currentTarget
    setActiveInfoCard(key)
  }
  const closeInfoCard = useCallback(() => {
    if (!activeInfoCard) return
    window.clearTimeout(infoCloseTimerRef.current)
    setIsInfoClosing(true)
    infoCloseTimerRef.current = window.setTimeout(() => {
      setActiveInfoCard(null)
      setIsInfoClosing(false)
    }, 170)
  }, [activeInfoCard])
  useEffect(() => {
    if (!activeInfoCard) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusFrame = window.requestAnimationFrame(() => infoDialogRef.current?.focus())
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeInfoCard()
        return
      }
      if (event.key !== 'Tab' || !infoDialogRef.current) return
      const controls = [...infoDialogRef.current.querySelectorAll('button:not([disabled])')]
      if (!controls.length) return
      const first = controls[0]
      const last = controls.at(-1)
      if (event.shiftKey && (document.activeElement === first || document.activeElement === infoDialogRef.current)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(infoCloseTimerRef.current)
      document.body.style.overflow = previousOverflow
      if (infoTriggerRef.current?.isConnected) infoTriggerRef.current.focus({ preventScroll: true })
    }
  }, [activeInfoCard, closeInfoCard])
  const quickLinks = [
    { label: 'My Attendance', to: '/staff-portal/my-attendance', icon: FiCheckCircle },
    { label: 'Apply Leave', to: '/staff-portal/leave', icon: FiCalendar },
    { label: 'My Documents', to: '/staff-portal/documents', icon: FiFileText },
    { label: 'My Tasks', to: '/staff-portal/tasks', icon: FiCheck },
  ]
  // Contact Information Form Local State
  const [contact, setContact] = useState({
    mobile: profileData.mobile,
    email: profileData.email,
    currentAddress: profileData.currentAddress,
    permanentAddress: profileData.permanentAddress,
    sameAsCurrent: profileData.sameAsCurrent,
    emergencyContactName: profileData.emergencyContactName,
    emergencyContactRelationship: profileData.emergencyContactRelationship,
    emergencyContactNumber: profileData.emergencyContactNumber,
  })

  // Draft state while in edit mode
  const [draft, setDraft] = useState({ ...contact })
  const [isEditing, setIsEditing] = useState(false)
  const [errors, setErrors] = useState({})
  const [toastMessage, setToastMessage] = useState('')
  const [previewDoc, setPreviewDoc] = useState(null)

  // Document status toggle for demo/review: allows toggling Verified / Pending / Missing
  const [documents, setDocuments] = useState(profileData.documents)

  const showToast = msg => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 3500)
  }

  // Validation function
  const validateForm = values => {
    const nextErrors = {}
    const mobilePattern = /^[6-9]\d{9}$/
    const emailPattern = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$/

    // Mobile validation
    if (!values.mobile?.trim()) {
      nextErrors.mobile = 'Mobile number is required.'
    } else if (!mobilePattern.test(values.mobile.trim())) {
      nextErrors.mobile = 'Enter a valid 10-digit Indian mobile number.'
    }

    // Email validation
    if (!values.email?.trim()) {
      nextErrors.email = 'Email address is required.'
    } else if (!emailPattern.test(values.email.trim())) {
      nextErrors.email = 'Enter a valid email address (e.g. name@college.edu).'
    }

    // Current address validation
    if (!values.currentAddress?.trim()) {
      nextErrors.currentAddress = 'Current address is required.'
    } else if (values.currentAddress.trim().length < 10) {
      nextErrors.currentAddress = 'Please enter a complete address (min 10 characters).'
    }

    // Permanent address validation
    if (!values.sameAsCurrent) {
      if (!values.permanentAddress?.trim()) {
        nextErrors.permanentAddress = 'Permanent address is required.'
      } else if (values.permanentAddress.trim().length < 10) {
        nextErrors.permanentAddress = 'Please enter a complete address (min 10 characters).'
      }
    }

    // Emergency Contact Name
    if (!values.emergencyContactName?.trim()) {
      nextErrors.emergencyContactName = 'Emergency contact name is required.'
    } else if (values.emergencyContactName.trim().length < 2) {
      nextErrors.emergencyContactName = 'Name must be at least 2 characters.'
    }

    // Emergency Contact Relationship
    if (!values.emergencyContactRelationship?.trim()) {
      nextErrors.emergencyContactRelationship = 'Relationship is required.'
    }

    // Emergency Contact Number
    if (!values.emergencyContactNumber?.trim()) {
      nextErrors.emergencyContactNumber = 'Emergency contact number is required.'
    } else if (!mobilePattern.test(values.emergencyContactNumber.trim())) {
      nextErrors.emergencyContactNumber = 'Enter a valid 10-digit mobile number.'
    } else if (values.emergencyContactNumber.trim() === values.mobile?.trim()) {
      nextErrors.emergencyContactNumber = 'Emergency number should be different from your own mobile number.'
    }

    return nextErrors
  }

  // Handle Input Changes
  const handleChange = (field, value) => {
    setDraft(prev => {
      const updated = { ...prev, [field]: value }
      if (field === 'currentAddress' && prev.sameAsCurrent) {
        updated.permanentAddress = value
      }
      return updated
    })

    // Clear field error on change
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }))
    }
  }

  // Handle "Same as current" Checkbox
  const handleSameAddressToggle = checked => {
    setDraft(prev => ({
      ...prev,
      sameAsCurrent: checked,
      permanentAddress: checked ? prev.currentAddress : prev.permanentAddress,
    }))
    if (errors.permanentAddress) {
      setErrors(prev => ({ ...prev, permanentAddress: '' }))
    }
  }

  // Start Editing
  const handleStartEdit = () => {
    setDraft({ ...contact })
    setErrors({})
    setIsEditing(true)
  }

  // Cancel Editing
  const handleCancelEdit = () => {
    setDraft({ ...contact })
    setErrors({})
    setIsEditing(false)
  }

  // Save Contact Form
  const handleSaveContact = e => {
    e.preventDefault()
    const validationErrors = validateForm(draft)

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      showToast('Please correct the highlighted form errors.')
      return
    }

    // Commit to local component state
    const savedData = {
      ...draft,
      permanentAddress: draft.sameAsCurrent ? draft.currentAddress : draft.permanentAddress,
    }
    setContact(savedData)
    setIsEditing(false)
    setErrors({})
    showToast('Contact information updated successfully.')
  }

  // Cycle document status for review testing (Verified -> Pending -> Missing -> Verified)
  const cycleDocStatus = docId => {
    setDocuments(prev =>
      prev.map(d => {
        if (d.id === docId) {
          const next =
            d.status === 'Verified'
              ? 'Pending'
              : d.status === 'Pending'
              ? 'Missing'
              : 'Verified'
          return { ...d, status: next }
        }
        return d
      })
    )
    showToast('Document verification status updated for preview.')
  }

  return (
    <div className="sp-page">
      {/* Page Header */}
      <header className="sp-heading">
        <div>
          <p className="sp-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>My Profile</h1>
          <p>
            Review your employment details, manage contact and emergency information,
            and view verified credential records.
          </p>
        </div>
        <div className="sp-profile-header-facts" aria-label="Staff schedule and joining information">
          <button type="button" className="sp-profile-header-fact" onClick={event => openInfoCard('joiningDate', event)}><span><FiCalendar aria-hidden="true" /></span><div><small>Joining Date</small><strong>{displayInfo(profileData.joiningDate)}</strong></div></button>
          <button type="button" className="sp-profile-header-fact" onClick={event => openInfoCard('workingShift', event)}><span><FiClock aria-hidden="true" /></span><div><small>Working Shift</small><strong>{displayInfo(profileData.shift)}</strong></div></button>
        </div>
      </header>

      <div className="sp-dashboard sp-profile-dashboard">
          <section className="sp-profile-overview" aria-labelledby="sp-profile-overview-title">
            <header className="sp-profile-overview__header">
              <div><p className="sp-eyebrow">STAFF SNAPSHOT</p><h2 id="sp-profile-overview-title">Staff Quick Overview</h2><p>Your current employment details at a glance.</p></div>
            </header>
            <div className="sp-profile-overview__grid">
              {overviewItems.map(({ label, value, icon: Icon }) => <button type="button" className="sp-profile-overview__item" key={label} onClick={event => openInfoCard(label === 'Employee ID' ? 'employeeId' : label === 'Employment Type' ? 'employmentType' : label.toLowerCase(), event)}>
                <span className="sp-profile-overview__icon"><Icon aria-hidden="true" /></span>
                <div><span>{label}</span><strong>{String(value ?? '').trim() || 'Not available'}</strong></div>
              </button>)}
            </div>
          </section>

          <section className="sp-profile-shortcuts" aria-labelledby="sp-profile-shortcuts-title">
            <div className="sp-profile-shortcuts__heading"><div><h2 id="sp-profile-shortcuts-title">Quick Access</h2><p>Go directly to a staff workspace.</p></div></div>
            <div className="sp-profile-shortcuts__grid">
              {quickLinks.map(({ label, to, icon: Icon }) => <Link className="sp-profile-shortcut" to={to} key={to}><span><Icon aria-hidden="true" /></span><strong>{label}</strong><FiChevronRight aria-hidden="true" className="sp-profile-shortcut__arrow" /></Link>)}
            </div>
          </section>

          {/* 1. Top Card: Avatar, Name, Lab Assistant chip, Chemistry Lab · Morning shift, Active status */}
          <section className="sp-profile-top-card">
            <div className="sp-profile-hero-left">
              <div className="sp-profile-avatar" aria-hidden="true">
                {(profileData.name || 'Staff').trim().charAt(0).toUpperCase()}
              </div>

              <div className="sp-profile-hero-info">
                <div className="sp-profile-name-row">
                  <h2>{profileData.name}</h2>
                  <span className="sp-chip-role">
                    {profileData.designation}
                  </span>
                  <span className="sp-badge-active">
                    {profileData.status}
                  </span>
                </div>

                <div className="sp-profile-subline">
                  <span>
                    <FiMapPin /> {profileData.department}
                  </span>
                  <span>·</span>
                  <span>
                    <FiClock /> Morning shift (08:30 AM – 04:30 PM)
                  </span>
                </div>
              </div>
            </div>

            <div className="sp-profile-hero-right">
              <span className="sp-profile-id-chip">
                <strong>ID:</strong> {profileData.employeeId}
              </span>
              <span className="sp-profile-id-chip">
                <strong>Joined:</strong> {profileData.joiningDate}
              </span>
            </div>
          </section>

          {/* 2-Column Grid: Employment Details & Contact Information */}
          <div className="sp-profile-grid">
            {/* 2. Read-only Section: Employment Details */}
            <section className="sp-card">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiBriefcase style={{ color: 'var(--brand)' }} /> Employment Details
                  </h3>
                  <p>Official institutional mapping & reporting structure (Read-only)</p>
                </div>
                <span className="sp-profile-id-chip">Institutional Record</span>
              </header>

                  <div className="sp-kv-grid">
                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Employee ID</span>
                      <span className="sp-kv-value">{profileData.employeeId}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Designation</span>
                      <span className="sp-kv-value">{profileData.designation}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Department</span>
                      <span className="sp-kv-value">{profileData.department}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Employment Type</span>
                      <span className="sp-kv-value">{profileData.employmentType}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Date of Joining</span>
                      <span className="sp-kv-value">{profileData.joiningDate}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">College Name</span>
                      <span className="sp-kv-value">{collegeName || '—'}</span>
                    </div>

                    <div className="sp-kv-item">
                      <span className="sp-kv-label">Assigned Shift</span>
                      <span className="sp-kv-value">{profileData.shift}</span>
                    </div>

                    <div className="sp-kv-item" style={{ gridColumn: '1 / -1' }}>
                      <span className="sp-kv-label">Reporting Officer</span>
                      <span className="sp-kv-value">{profileData.reportingOfficer}</span>
                    </div>

                    <div className="sp-kv-item" style={{ gridColumn: '1 / -1', borderBottom: 'none' }}>
                      <span className="sp-kv-label">Educational Qualification</span>
                      <span className="sp-kv-value">{profileData.qualification}</span>
                    </div>
                  </div>

                  <div className="sp-info-callout">
                    <FiInfo aria-hidden="true" />
                    <span>
                      Official employment records, designations and reporting hierarchies are
                      authoritative and can only be altered by the HR & Registrar Office.
                    </span>
                  </div>
            </section>

            {/* 3. Editable Section: Contact Information */}
            <section className="sp-card">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiPhone style={{ color: '#0d9488' }} /> Contact Information
                  </h3>
                  <p>Personal communication details & emergency contacts</p>
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    className="sp-btn-secondary"
                    onClick={handleStartEdit}
                    style={{ padding: '6px 12px', fontSize: '11px' }}
                  >
                    <FiEdit2 /> Edit Information
                  </button>
                )}
              </header>

              {isEditing ? (
                /* EDIT FORM */
                <form className="sp-contact-form" onSubmit={handleSaveContact} noValidate>
                  <div className="sp-form-grid">
                    {/* Mobile Number */}
                    <div className={`sp-form-group ${errors.mobile ? 'has-error' : ''}`}>
                      <label htmlFor="pf-mobile">
                        <span>Mobile Number <strong className="sp-required">*</strong></span>
                      </label>
                      <input
                        id="pf-mobile"
                        type="tel"
                        maxLength={10}
                        placeholder="10-digit Indian mobile"
                        value={draft.mobile}
                        onChange={e => handleChange('mobile', e.target.value.replace(/\D/g, ''))}
                      />
                      {errors.mobile && <span className="sp-field-error">{errors.mobile}</span>}
                    </div>

                    {/* Email */}
                    <div className={`sp-form-group ${errors.email ? 'has-error' : ''}`}>
                      <label htmlFor="pf-email">
                        <span>Email Address <strong className="sp-required">*</strong></span>
                      </label>
                      <input
                        id="pf-email"
                        type="email"
                        placeholder="name@college.edu"
                        value={draft.email}
                        onChange={e => handleChange('email', e.target.value)}
                      />
                      {errors.email && <span className="sp-field-error">{errors.email}</span>}
                    </div>

                    {/* Current Address */}
                    <div className={`sp-form-group sp-form-full ${errors.currentAddress ? 'has-error' : ''}`}>
                      <label htmlFor="pf-cur-addr">
                        <span>Current Residential Address <strong className="sp-required">*</strong></span>
                      </label>
                      <textarea
                        id="pf-cur-addr"
                        rows={2}
                        placeholder="House/flat, street, city, state and pincode"
                        value={draft.currentAddress}
                        onChange={e => handleChange('currentAddress', e.target.value)}
                      />
                      {errors.currentAddress && (
                        <span className="sp-field-error">{errors.currentAddress}</span>
                      )}
                    </div>

                    {/* Same as Current Address Checkbox */}
                    <div className="sp-form-full">
                      <label className="sp-checkbox-row">
                        <input
                          type="checkbox"
                          checked={draft.sameAsCurrent}
                          onChange={e => handleSameAddressToggle(e.target.checked)}
                        />
                        <span>Permanent address is same as current address</span>
                      </label>
                    </div>

                    {/* Permanent Address */}
                    <div className={`sp-form-group sp-form-full ${errors.permanentAddress ? 'has-error' : ''}`}>
                      <label htmlFor="pf-perm-addr">
                        <span>Permanent Address {!draft.sameAsCurrent && <strong className="sp-required">*</strong>}</span>
                      </label>
                      <textarea
                        id="pf-perm-addr"
                        rows={2}
                        disabled={draft.sameAsCurrent}
                        placeholder={draft.sameAsCurrent ? 'Same as current residential address' : 'Permanent hometown address, state and pincode'}
                        value={draft.sameAsCurrent ? draft.currentAddress : draft.permanentAddress}
                        onChange={e => handleChange('permanentAddress', e.target.value)}
                      />
                      {errors.permanentAddress && (
                        <span className="sp-field-error">{errors.permanentAddress}</span>
                      )}
                    </div>

                    {/* Emergency Contact Name */}
                    <div className={`sp-form-group ${errors.emergencyContactName ? 'has-error' : ''}`}>
                      <label htmlFor="pf-em-name">
                        <span>Emergency Contact Person <strong className="sp-required">*</strong></span>
                      </label>
                      <input
                        id="pf-em-name"
                        type="text"
                        placeholder="Full name"
                        value={draft.emergencyContactName}
                        onChange={e => handleChange('emergencyContactName', e.target.value)}
                      />
                      {errors.emergencyContactName && (
                        <span className="sp-field-error">{errors.emergencyContactName}</span>
                      )}
                    </div>

                    {/* Emergency Contact Relationship */}
                    <div className={`sp-form-group ${errors.emergencyContactRelationship ? 'has-error' : ''}`}>
                      <label htmlFor="pf-em-rel">
                        <span>Relationship <strong className="sp-required">*</strong></span>
                      </label>
                      <select
                        id="pf-em-rel"
                        value={draft.emergencyContactRelationship}
                        onChange={e => handleChange('emergencyContactRelationship', e.target.value)}
                      >
                        <option value="">-- Choose Relationship --</option>
                        <option value="Spouse">Spouse</option>
                        <option value="Parent">Parent</option>
                        <option value="Sibling">Sibling</option>
                        <option value="Son/Daughter">Son/Daughter</option>
                        <option value="Guardian">Guardian</option>
                        <option value="Relative">Relative</option>
                      </select>
                      {errors.emergencyContactRelationship && (
                        <span className="sp-field-error">{errors.emergencyContactRelationship}</span>
                      )}
                    </div>

                    {/* Emergency Contact Number */}
                    <div className={`sp-form-group sp-form-full ${errors.emergencyContactNumber ? 'has-error' : ''}`}>
                      <label htmlFor="pf-em-phone">
                        <span>Emergency Contact Phone Number <strong className="sp-required">*</strong></span>
                      </label>
                      <input
                        id="pf-em-phone"
                        type="tel"
                        maxLength={10}
                        placeholder="10-digit mobile number"
                        value={draft.emergencyContactNumber}
                        onChange={e => handleChange('emergencyContactNumber', e.target.value.replace(/\D/g, ''))}
                      />
                      {errors.emergencyContactNumber && (
                        <span className="sp-field-error">{errors.emergencyContactNumber}</span>
                      )}
                    </div>
                  </div>

                  {/* Form Actions: Save & Cancel */}
                  <div className="sp-contact-actions">
                    <button
                      type="button"
                      className="sp-btn-secondary"
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="sp-btn-primary">
                      <FiCheck /> Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                /* READ-ONLY VIEW OF CONTACT INFO */
                <div className="sp-kv-grid">
                  <div className="sp-kv-item">
                    <span className="sp-kv-label">Mobile Number</span>
                    <span className="sp-kv-value">{contact.mobile || '—'}</span>
                  </div>

                  <div className="sp-kv-item">
                    <span className="sp-kv-label">Email Address</span>
                    <span className="sp-kv-value">{contact.email || '—'}</span>
                  </div>

                  <div className="sp-kv-item" style={{ gridColumn: '1 / -1' }}>
                    <span className="sp-kv-label">Current Residential Address</span>
                    <span className="sp-kv-value">{contact.currentAddress || '—'}</span>
                  </div>

                  <div className="sp-kv-item" style={{ gridColumn: '1 / -1' }}>
                    <span className="sp-kv-label">Permanent Address</span>
                    <span className="sp-kv-value">
                      {contact.sameAsCurrent
                        ? `${contact.currentAddress} (Same as current)`
                        : contact.permanentAddress || '—'}
                    </span>
                  </div>

                  <div className="sp-kv-item">
                    <span className="sp-kv-label">Emergency Contact Name</span>
                    <span className="sp-kv-value">
                      {contact.emergencyContactName} ({contact.emergencyContactRelationship || 'Contact'})
                    </span>
                  </div>

                  <div className="sp-kv-item">
                    <span className="sp-kv-label">Emergency Phone Number</span>
                    <span className="sp-kv-value">{contact.emergencyContactNumber || '—'}</span>
                  </div>
                </div>
              )}
            </section>

            {/* 4. Documents Summary: ID proof, appointment letter, qualification certificate with status chips */}
            <section className="sp-card sp-profile-full">
              <header className="sp-card-header">
                <div>
                  <h3>
                    <FiFileText style={{ color: '#8b5cf6' }} /> Documents Summary
                  </h3>
                  <p>Identity proof, service contracts, and verified qualification records</p>
                </div>
                <span className="sp-profile-id-chip">
                  {documents.filter(d => d.status === 'Verified').length} of {documents.length} Verified
                </span>
              </header>

                <div className="sp-doc-grid">
                  {documents.map(doc => (
                    <article key={doc.id} className="sp-doc-card">
                      <div className="sp-doc-card-top">
                        <div className="sp-doc-icon">
                          <FiFileText />
                        </div>
                        <div className="sp-doc-title-wrap">
                          <h4>{doc.name}</h4>
                          <span className="sp-doc-meta">
                            {doc.type} · {doc.fileSize}
                          </span>
                          <span className="sp-doc-meta">Uploaded: {doc.uploadDate}</span>
                        </div>
                      </div>

                      <div className="sp-doc-footer">
                        {/* Read-only Document Status Chip */}
                        <span className={`sp-doc-badge is-${doc.status.toLowerCase()}`}>
                          {doc.status === 'Verified' && <FiCheckCircle aria-hidden="true" />}
                          {doc.status === 'Pending' && <FiClock aria-hidden="true" />}
                          {doc.status === 'Missing' && <FiAlertTriangle aria-hidden="true" />}
                          <span>{doc.status}</span>
                        </span>

                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="sp-doc-action-btn"
                            onClick={() => setPreviewDoc(doc)}
                            title="View Document Details"
                          >
                            <FiEye /> View
                          </button>
                          <button
                            type="button"
                            className="sp-doc-action-btn"
                            onClick={() => showToast(`Simulated download: ${doc.name}.pdf`)}
                            title="Download Document"
                          >
                            <FiDownload /> Download
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
            </section>
          </div>
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <dialog className="portal-dialog" open style={{ zIndex: 9999 }}>
          <header>
            <h2>{previewDoc.name}</h2>
            <button
              type="button"
              onClick={() => setPreviewDoc(null)}
              aria-label="Close dialog"
            >
              <FiX />
            </button>
          </header>

          <div className="portal-profile" style={{ margin: '14px 0' }}>
            <div>
              <dt>Document Classification</dt>
              <dd>{previewDoc.type}</dd>
            </div>
            <div>
              <dt>Verification Status</dt>
              <dd>
                <span className={`sp-doc-badge is-${previewDoc.status.toLowerCase()}`}>
                  {previewDoc.status}
                </span>
              </dd>
            </div>
            <div>
              <dt>File Size & Format</dt>
              <dd>PDF Document · {previewDoc.fileSize}</dd>
            </div>
            <div>
              <dt>Verification Timestamp</dt>
              <dd>{previewDoc.uploadDate} (HR Verified)</dd>
            </div>
          </div>

          <div
            style={{
              padding: '24px',
              border: '1px dashed var(--border)',
              borderRadius: '8px',
              background: 'var(--surface-soft)',
              textAlign: 'center',
              margin: '12px 0 20px',
            }}
          >
            <FiFileText style={{ width: '40px', height: '40px', color: 'var(--brand)', marginBottom: '8px' }} />
            <p style={{ margin: 0, fontSize: '13px', fontWeight: '600' }}>
              Official College Digital Record: {previewDoc.name}
            </p>
            <small style={{ color: 'var(--text-muted)' }}>
              Digitally signed and archived in the institutional staff registry.
            </small>
          </div>

          <div className="portal-actions">
            <button
              type="button"
              onClick={() => {
                showToast(`Downloaded: ${previewDoc.name}.pdf`)
                setPreviewDoc(null)
              }}
            >
              <FiDownload /> Download PDF
            </button>
            <button type="button" className="primary" onClick={() => setPreviewDoc(null)}>
              Close
            </button>
          </div>
        </dialog>
      )}

      {activeInfoCard && infoDetails[activeInfoCard] && (() => {
        const detail = infoDetails[activeInfoCard]
        const DetailIcon = detail.icon
        return <div className={`sp-profile-info-backdrop ${isInfoClosing ? 'is-closing' : ''}`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeInfoCard() }}>
          <section className={`sp-profile-info-modal ${activeInfoCard === 'joiningDate' ? 'sp-profile-info-modal--service-record' : ''} ${activeInfoCard === 'department' ? 'sp-profile-info-modal--department-record' : ''} ${activeInfoCard === 'designation' ? 'sp-profile-info-modal--designation-record' : ''} ${activeInfoCard === 'employeeId' ? 'sp-profile-info-modal--employee-record' : ''}`} ref={infoDialogRef} role="dialog" aria-modal="true" aria-labelledby="sp-profile-info-title" tabIndex={-1}>
            <header className="sp-profile-info-modal__header">
              <span className="sp-profile-info-modal__icon"><DetailIcon aria-hidden="true" /></span>
              <div><p className="sp-eyebrow">STAFF INFORMATION</p><h2 id="sp-profile-info-title">{detail.title}</h2></div>
              <button className="sp-profile-info-modal__close-icon" type="button" onClick={closeInfoCard} aria-label={`Close ${detail.title}`}><FiX aria-hidden="true" /></button>
            </header>
            {activeInfoCard === 'joiningDate' ? <div className="sp-service-record">
              <section className="sp-service-record__section" aria-labelledby="sp-employment-information-title">
                <div className="sp-service-record__section-heading"><span className="sp-profile-info-modal__icon"><FiBriefcase aria-hidden="true" /></span><div><h3 id="sp-employment-information-title">Employment Information</h3><p>Current staff record and employment dates</p></div></div>
                  <dl className="sp-service-record__fields sp-service-record__fields--employment">
                  {[
                    ['Employee Name', profileData.fullName || profileData.name || identity.fullName],
                    ['Employee ID', profileData.employeeId || identity.employeeId],
                    ['Department', profileData.department || identity.department],
                    ['Designation', profileData.designation || identity.designation],
                    ['Joining Date', profileData.joiningDate || identity.joiningDate],
                    ['Employment Type', profileData.employmentType],
                    ['Employment Status', profileData.employmentStatus || identity.employmentStatus || profileData.status],
                    ['Years of Service', serviceRecord ? `${serviceRecord.years} years${serviceRecord.months ? `, ${serviceRecord.months} months` : ''}` : ''],
                  ].filter(([, value]) => hasDisplayValue(value)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}
                </dl>
              </section>
            </div> : activeInfoCard === 'department' ? <div className="sp-department-record">
              {departmentSections.map(section => {
                const fields = section.fields.filter(([, value]) => hasDisplayValue(value))
                if (!fields.length) return null
                const SectionIcon = section.icon
                return <section className="sp-department-record__section" key={section.title} aria-label={section.title}>
                  <header className="sp-department-record__heading"><span className="sp-profile-info-modal__icon"><SectionIcon aria-hidden="true" /></span><h3>{section.title}</h3></header>
                  <dl className="sp-department-record__fields">
                    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}
                  </dl>
                </section>
              })}
            </div> : activeInfoCard === 'employeeId' ? <div className="sp-employee-record">
              <section className="sp-employee-record__identity" aria-label="Employee identity overview">
                <div className="sp-employee-record__avatar">
                  {employeeProfileImage ? <img src={employeeProfileImage} alt={displayInfo(profileData.fullName || profileData.name || identity.fullName || identity.name)} /> : <span>{(profileData.name || identity.name || 'S').trim().charAt(0).toUpperCase()}</span>}
                </div>
                <div className="sp-employee-record__identity-main">
                  <p className="sp-eyebrow">EMPLOYEE IDENTITY</p>
                  <h3>{displayInfo(profileData.fullName || profileData.name || identity.fullName || identity.name)}</h3>
                  <div className="sp-employee-record__identity-meta"><span>{displayInfo(profileData.designation || identity.designation)}</span><span>{displayInfo(profileData.department || identity.department)}</span></div>
                </div>
                <div className="sp-employee-record__id-highlight"><small>EMPLOYEE ID</small><strong>{displayInfo(profileData.employeeId || identity.employeeId)}</strong></div>
                <span className="sp-employee-record__status">{displayInfo(profileData.employmentStatus || identity.employmentStatus || profileData.status)}</span>
              </section>
              <section className="sp-employee-record__summary" aria-label="Employee account and record status">
                {employeeStatusCards.map(({ label, value, icon: SummaryIcon }) => <article className="sp-employee-record__summary-card" key={label}>
                  <span><SummaryIcon aria-hidden="true" /></span><div><small>{label}</small><strong>{displayInfo(value)}</strong></div>
                </article>)}
              </section>
              <div className="sp-employee-record__layout">
                <section className="sp-employee-record__section" aria-label="Employment reference">
                  <header><span className="sp-profile-info-modal__icon"><FiBriefcase aria-hidden="true" /></span><div><small>STAFF RECORD</small><h3>Employment Reference</h3></div></header>
                  <dl>{employeeReferenceFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}</dl>
                </section>
                <div className="sp-employee-record__side-sections">
                  <section className="sp-employee-record__section" aria-label="Work schedule">
                    <header><span className="sp-profile-info-modal__icon"><FiClock aria-hidden="true" /></span><div><small>DAILY SCHEDULE</small><h3>Work Schedule</h3></div></header>
                    <dl>{workScheduleFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}</dl>
                  </section>
                  <section className="sp-employee-record__section" aria-label="Staff identity">
                    <header><span className="sp-profile-info-modal__icon"><FiUser aria-hidden="true" /></span><div><small>IDENTITY</small><h3>Staff Identity</h3></div></header>
                    <dl>{staffIdentityFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}</dl>
                  </section>
                </div>
              </div>
            </div> : activeInfoCard === 'designation' ? <div className="sp-designation-record">
              {designationColumns.map((column, columnIndex) => <div className="sp-designation-record__column" key={`designation-column-${columnIndex}`}>
                {column.map(section => {
                  const SectionIcon = section.icon
                  const hasAvailableFields = section.fields.some(([, value]) => value != null && String(value).trim() !== '')
                  return <section className="sp-designation-record__section" key={section.title} aria-label={section.title}>
                    <header className="sp-designation-record__heading"><span className="sp-profile-info-modal__icon"><SectionIcon aria-hidden="true" /></span><div><small>{section.title.toUpperCase()}</small><h3>{section.title}</h3></div></header>
                    {hasAvailableFields ? <>
                      {section.title === 'Reporting Hierarchy' && <div className="sp-designation-record__hierarchy">
                        <span>{displayInfo(profileData.fullName || profileData.name || identity.fullName || identity.name)}</span>
                        <i aria-hidden="true" />
                        <strong>{displayInfo(profileData.immediateSupervisor || identity.immediateSupervisor || profileData.reportingOfficer || identity.reportingOfficer)}</strong>
                      </div>}
                      <dl className="sp-designation-record__fields">
                        {section.fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}
                      </dl>
                    </> : <p className="sp-designation-record__empty">Additional information not available.</p>}
                  </section>
                })}
              </div>)}
            </div> : activeInfoCard === 'workingShift' ? <div className="sp-working-shift-details">
              <dl className="sp-profile-info-modal__details">
                {detail.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}
              </dl>
              <section className="sp-daily-schedule" aria-labelledby="sp-daily-schedule-title">
                <h3 id="sp-daily-schedule-title">Daily Schedule</h3>
                <div className="sp-daily-schedule__track">
                  <article className="sp-daily-schedule__endpoint">
                    <span className="sp-daily-schedule__icon"><FiSun aria-hidden="true" /></span>
                    <strong>{displayInfo(normalizeShiftTime(shiftStart))}</strong>
                    <small>Shift Starts</small>
                  </article>
                  <div className="sp-daily-schedule__connector" aria-label={`${shiftDurationMinutes != null ? `${Math.floor(shiftDurationMinutes / 60)} hours${shiftDurationMinutes % 60 ? ` ${shiftDurationMinutes % 60} minutes` : ''}` : 'Duration not available'} between shift start and end`}>
                    <span className="sp-daily-schedule__line"><i /><i /></span>
                    <span className="sp-daily-schedule__duration">{shiftDurationMinutes != null ? `${Math.floor(shiftDurationMinutes / 60)}${shiftDurationMinutes % 60 ? `h ${shiftDurationMinutes % 60}m` : ' Hours'}` : 'Not available'}</span>
                  </div>
                  <article className="sp-daily-schedule__endpoint">
                    <span className="sp-daily-schedule__icon"><FiMoon aria-hidden="true" /></span>
                    <strong>{displayInfo(normalizeShiftTime(shiftEnd))}</strong>
                    <small>Shift Ends</small>
                  </article>
                </div>
              </section>
            </div> : <dl className="sp-profile-info-modal__details">
              {detail.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayInfo(value)}</dd></div>)}
            </dl>}
            <footer className="sp-profile-info-modal__footer"><button type="button" className="sp-profile-info-modal__close-button" onClick={closeInfoCard}>Close</button></footer>
          </section>
        </div>
      })()}

      {/* Interactive Toast Notification */}
      {toastMessage && (
        <div className="sp-toast" role="status">
          <FiCheck />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  )
}
