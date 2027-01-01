import { ProjectSelect as SearchableSelectImports_ProjectSelect } from '../../components/SearchableSelect'
import GlobalSettings from '../settings/GlobalSettings.jsx'
import { showWarning as toastImports_showWarning } from '../../utils/toast'
import useToastStateImports_default from '../../hooks/useToastState'
import { useEffect as reactImports_useEffect, useRef as reactImports_useRef, useState as reactImports_useState } from 'react'
import { FiActivity, FiBookOpen, FiChevronDown, FiClock, FiCreditCard, FiEdit2, FiHash, FiLogOut, FiMapPin, FiShield, FiUser, FiX } from 'react-icons/fi'
import StatusBadge from '../../components/StatusBadge'
import DashboardLayoutImports_default from '../../layouts/DashboardLayout'
import { API_BASE_URL as apiEndpointsImports_API_BASE_URL, authAccessApi, lookupIndianPincode as apiEndpointsImports_lookupIndianPincode, profileApi as apiEndpointsImports_profileApi } from '../../api/apiEndpoints'
import { getDepartments as collegeApiImports_getDepartments } from '../../auth/collegeApi'
import { getAccessToken as authImports_getAccessToken, getUserRole as authImports_getUserRole, getUserRoleDisplayName, signOut as authImports_signOut } from '../../auth/auth'
import { accessGovernance } from '../../services/accessGovernanceService.js'
import { ROLES as rolesImports_ROLES } from '../../auth/roles'
import { Navigate as react_router_domImports_Navigate, useSearchParams as react_router_domImports_useSearchParams, useNavigate as react_router_domImports_useNavigate } from 'react-router-dom'
import './MyProfile.css'
import './AccountProfile.css'

// MyProfile screen and private helpers.
const MyProfileScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const showWarning = toastImports_showWarning
const useToastState = useToastStateImports_default
const useEffect = reactImports_useEffect
const useRef = reactImports_useRef
const useState = reactImports_useState
const useSearchParams = react_router_domImports_useSearchParams
const useNavigate = react_router_domImports_useNavigate
const DashboardLayout = DashboardLayoutImports_default
const lookupIndianPincode = apiEndpointsImports_lookupIndianPincode
const profileApi = apiEndpointsImports_profileApi
const API_BASE_URL = apiEndpointsImports_API_BASE_URL
const getDepartments = collegeApiImports_getDepartments
const getUserRole = authImports_getUserRole
const signOut = authImports_signOut
const getAccessToken = authImports_getAccessToken
const ROLES = rolesImports_ROLES

const emptyForm = { fullName: '', email: '', mobile: '', dateOfBirth: '', gender: '', departmentId: '', designation: '', collegeType: '', universityName: '', collegeEmail: '', collegeMobile: '', collegePhone: '', collegeAddressLine1: '', collegeAddressLine2: '', collegeCity: '', collegeDistrict: '', collegeState: '', collegeCountry: '', collegePincode: '', collegeWebsite: '', houseNumber: '', address: '', permanentHouseNumber: '', permanentAddress: '', sameAsCurrentAddress: false, pincode: '', city: '', district: '', state: '', permanentPincode: '', permanentCity: '', permanentDistrict: '', permanentState: '', bio: '', aadhaarNumber: '', panNumber: '', bankName: '', bankAccountNumber: '', ifscCode: '', uanNumber: '', pfNumber: '' }
const emptyErrors = {}
const profileFieldLabel = (field) => ({ fullName: 'Full name', email: 'Email address', mobile: 'Mobile number', dateOfBirth: 'Date of birth', houseNumber: 'Current house number', pincode: 'Current PIN code', city: 'Current city', district: 'Current district', state: 'Current state', permanentHouseNumber: 'Permanent house number', permanentPincode: 'Permanent PIN code', permanentCity: 'Permanent city', permanentDistrict: 'Permanent district', permanentState: 'Permanent state', collegeType: 'College type', universityName: 'University name', collegeEmail: 'College email', collegeMobile: 'College mobile', collegePhone: 'College phone', collegeWebsite: 'Website', collegePincode: 'College PIN code', collegeCity: 'College city', collegeDistrict: 'College district', collegeState: 'College state', collegeCountry: 'College country', aadhaarNumber: 'Aadhaar number', panNumber: 'PAN number', bankName: 'Bank name', bankAccountNumber: 'Bank account number', ifscCode: 'IFSC code', uanNumber: 'UAN number', pfNumber: 'PF number' })[field] || field.replace(/([A-Z])/g, ' $1')
const profileErrorMessage = (error, fallback) => {
  if (error?.status === 401) return 'Your session has expired. Please sign in again.'
  if (error?.status >= 500) return 'Profile information is temporarily unavailable.'
  const message = String(error?.message || '').trim()
  return /\/api\/v\d+|\b(?:GET|POST|PUT|PATCH|DELETE)\b/i.test(message) ? fallback : message || fallback
}
const display = (value) => value === null || value === undefined || String(value).trim() === '' ? '-' : value
const formatLastLogin = (value) => {
  if (!value) return '-'
  const raw = String(value).trim()
  const date = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`)
  return Number.isNaN(date.getTime()) ? '-' : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(date)
}
const formatDateOnly = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? display(value).split('T')[0] : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date)
}
const initials = (name) => String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U'
const isSuperAdminRole = (role) => {
  const normalized = String(role || '').trim().toLowerCase().replace(/[\s_-]+/g, '')
  return normalized === 'superadmin' || normalized === 'superadministrator'
}
const tokenHasSuperAdminRole = () => {
  try {
    const token = getAccessToken()
    const payloadPart = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/')
    if (!payloadPart) return false
    const payload = JSON.parse(atob(payloadPart))
    const roles = [payload.role, payload.roles, payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']].flat().filter(Boolean)
    return roles.some(isSuperAdminRole)
  } catch {
    return false
  }
}
const hasSuperAdminRole = profile => getUserRole() === ROLES.SUPER_ADMIN || isSuperAdminRole(profile?.role) || tokenHasSuperAdminRole()
const confirmPlatformProfile = async profile => {
  if (!hasSuperAdminRole(profile)) return false
  try {
    const access = await authAccessApi.get()
    return access?.isSuperAdmin === true && access.profileCompleted === true
  } catch {
    return false
  }
}
const authenticatedStorage = () => [localStorage, sessionStorage].find(storage => storage.getItem('btech-authenticated') === 'true')
const profilePhotoUrl = (path) => {
  const value = String(path || '').trim()
  if (!value || /^(data:|https?:\/\/)/i.test(value)) return value
  const apiBase = import.meta.env.DEV ? '' : API_BASE_URL
  return `${apiBase}/${value.replace(/^\/+/, '')}`
}
const validate = (form, addressOptional = false, minAge = 18, resolvedStates = { current: '', permanent: '' }) => {
  const errors = {}
  const name = form.fullName.trim()
  const email = form.email.trim()
  if (!name) errors.fullName = 'Full name is required.'
  else if (!/^[A-Za-z][A-Za-z .'-]{2,79}$/.test(name)) errors.fullName = 'Enter a valid full name.'
  if (!email) errors.email = 'Email address is required.'
  else if (/\.\./.test(email) || !/^[A-Za-z0-9](?:[A-Za-z0-9._+-]{0,62}[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z]{2,})+$/.test(email)) errors.email = 'Enter a valid email address.'
  if (!/^[6-9]\d{9}$/.test(form.mobile)) errors.mobile = 'Enter a valid 10-digit Indian mobile number.'
  if (!addressOptional && !form.houseNumber.trim()) errors.houseNumber = 'House number is required.'
  if (form.dateOfBirth) {
    const dob = new Date(`${form.dateOfBirth}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (Number.isNaN(dob.getTime()) || dob >= today) {
      errors.dateOfBirth = 'Date of birth must be in the past.'
    } else {
      let age = today.getFullYear() - dob.getFullYear()
      const monthDiff = today.getMonth() - dob.getMonth()
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age -= 1
      if (age < minAge) errors.dateOfBirth = `Minimum age must be ${minAge} years.`
    }
  }
  if (form.pincode && !/^\d{6}$/.test(form.pincode)) errors.pincode = 'Enter a valid 6-digit PIN code.'
  if (form.permanentPincode && !/^\d{6}$/.test(form.permanentPincode)) errors.permanentPincode = 'Enter a valid 6-digit PIN code.'
  const placePattern = /^[A-Za-z][A-Za-z .'-]{1,99}$/
  if (form.city.trim() && !placePattern.test(form.city.trim())) errors.city = 'Enter a valid city name (letters only).'
  if (form.district.trim() && !placePattern.test(form.district.trim())) errors.district = 'Enter a valid district name (letters only).'
  if (form.state.trim() && !placePattern.test(form.state.trim())) errors.state = 'Enter a valid state name (letters only).'
  if (form.permanentCity.trim() && !placePattern.test(form.permanentCity.trim())) errors.permanentCity = 'Enter a valid city name (letters only).'
  if (form.permanentDistrict.trim() && !placePattern.test(form.permanentDistrict.trim())) errors.permanentDistrict = 'Enter a valid district name (letters only).'
  if (form.permanentState.trim() && !placePattern.test(form.permanentState.trim())) errors.permanentState = 'Enter a valid state name (letters only).'
  if (form.collegeCity.trim() && !placePattern.test(form.collegeCity.trim())) errors.collegeCity = 'Enter a valid city name (letters only).'
  if (form.collegeDistrict.trim() && !placePattern.test(form.collegeDistrict.trim())) errors.collegeDistrict = 'Enter a valid district name (letters only).'
  if (form.collegeState.trim() && !placePattern.test(form.collegeState.trim())) errors.collegeState = 'Enter a valid state name (letters only).'
  if (form.collegeCountry.trim() && !placePattern.test(form.collegeCountry.trim())) errors.collegeCountry = 'Enter a valid country name (letters only).'
  const orgPattern = /^[A-Za-z][A-Za-z .&/'-]{1,149}$/
  if (form.collegeType.trim() && !orgPattern.test(form.collegeType.trim())) errors.collegeType = 'Enter a valid college type (letters only).'
  if (form.universityName.trim() && !orgPattern.test(form.universityName.trim())) errors.universityName = 'Enter a valid university name (letters only).'
  const collegeEmail = String(form.collegeEmail || '').trim()
  if (collegeEmail && (/\.\./.test(collegeEmail) || !/^[A-Za-z0-9](?:[A-Za-z0-9._+-]{0,62}[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z]{2,})+$/.test(collegeEmail))) {
    errors.collegeEmail = 'Enter a valid college email address.'
  }
  const collegeMobile = String(form.collegeMobile || '').trim()
  if (collegeMobile && !/^[6-9]\d{9}$/.test(collegeMobile)) {
    errors.collegeMobile = 'Enter a valid 10-digit Indian mobile number.'
  }
  const collegePhone = String(form.collegePhone || '').trim()
  if (collegePhone) {
    const phoneDigits = collegePhone.replace(/\D/g, '')
    if (!/^\+?[\d\s-]{8,16}$/.test(collegePhone) || phoneDigits.length < 8 || phoneDigits.length > 12) {
      errors.collegePhone = 'Enter a valid phone number (8 to 12 digits, no letters or special characters).'
    }
  }
  const collegePin = String(form.collegePincode || '').trim()
  if (collegePin && !/^\d{6}$/.test(collegePin)) {
    errors.collegePincode = 'Enter a valid 6-digit PIN code.'
  }
  const website = String(form.collegeWebsite || '').trim()
  if (website) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`)
      const validHost = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(parsed.hostname) && /\.[A-Za-z]{2,}$/.test(parsed.hostname)
      if (!validHost || /[\s$`^*<>"{}|\\]/.test(website)) {
        errors.collegeWebsite = 'Enter a valid website URL (e.g., https://www.college.edu.in).'
      }
    } catch {
      errors.collegeWebsite = 'Enter a valid website URL (e.g., https://www.college.edu.in).'
    }
  }
  if (resolvedStates?.current && form.state.trim() && form.state.trim().toLowerCase() !== resolvedStates.current.trim().toLowerCase()) {
    errors.state = `State does not match PIN code ${form.pincode} (expected ${resolvedStates.current}).`
  }
  if (resolvedStates?.permanent && form.permanentState.trim() && form.permanentState.trim().toLowerCase() !== resolvedStates.permanent.trim().toLowerCase()) {
    errors.permanentState = `State does not match PIN code ${form.permanentPincode} (expected ${resolvedStates.permanent}).`
  }
  if (form.aadhaarNumber && !/^\d{12}$/.test(form.aadhaarNumber)) errors.aadhaarNumber = 'Enter a valid 12-digit Aadhaar number.'
  if (form.panNumber && !/^[A-Z]{5}\d{4}[A-Z]$/.test(form.panNumber)) errors.panNumber = 'Enter a valid PAN number in format ABCDE1234F (5 letters, 4 digits, 1 letter).'
  const bankName = String(form.bankName || '').trim()
  if (bankName && !/^[A-Za-z][A-Za-z .&'-]{1,119}$/.test(bankName)) errors.bankName = 'Enter a valid bank name (letters only).'
  const bankAcc = String(form.bankAccountNumber || '').trim()
  if (bankAcc && !/^\d{9,18}$/.test(bankAcc)) errors.bankAccountNumber = 'Enter a valid 9 to 18-digit bank account number.'
  if (form.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.ifscCode)) errors.ifscCode = 'Enter a valid IFSC code.'
  if (form.uanNumber && !/^\d{12}$/.test(form.uanNumber)) errors.uanNumber = 'Enter a valid 12-digit UAN.'
  const pf = String(form.pfNumber || '').trim()
  if (pf && !/^[A-Za-z0-9][A-Za-z0-9/-]{4,20}[A-Za-z0-9]$/.test(pf)) errors.pfNumber = 'Enter a valid PF number (6 to 22 characters).'
  return errors
}

const roleName = (role) => {
  const name = String(role ?? '').trim()
  return /^[a-z][a-z_]+$/i.test(name) && name.includes('_')
    ? name.split('_').filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join(' ')
    : name
}

function DetailSection({ icon: Icon, title, children, fullWidth = false }) {
  return (
    <section className={`account-profile-panel${fullWidth ? ' account-profile-panel--full' : ''}`}>
      <header><span><Icon aria-hidden="true" /></span><h2>{title}</h2></header>
      {children}
    </section>
  )
}

function Detail({ label, value, wide = false, icon: Icon }) {
  const missing = display(value) === '-'
  return (
    <div className={wide ? 'account-profile-field--wide' : undefined}>
      <dt>{Icon && <Icon aria-hidden="true" />}{label}</dt>
      <dd className={missing ? 'account-profile-missing' : undefined}>{missing ? 'Not provided' : value}</dd>
    </div>
  )
}

function AddressCard({ title, houseNumber, address, city, district, state, pincode }) {
  const fields = [
    { label: 'House Number', value: houseNumber },
    { label: 'PIN Code', value: pincode },
    { label: 'Address', value: address, wide: true },
    { label: 'City / Block', value: city },
    { label: 'District', value: district },
    { label: 'State', value: state },
  ].filter(field => display(field.value) !== '-')

  return (
    <section className="account-profile-address">
      <h3>{title}</h3>
      {fields.length ? <dl className="account-profile-fields">{fields.map(field => <Detail key={field.label} {...field} />)}</dl>
        : <p className="account-profile-missing">Not provided</p>}
    </section>
  )
}

function MyProfile({ layout: Layout = DashboardLayout, showLogout = false } = {}) {
  const [queryParams] = useSearchParams()
  const navigate = useNavigate()
  const forceProfileSetup = queryParams.get('setup') === '1' || queryParams.get('profileSetup') === '1'
  const passwordSetupPending = queryParams.get('setup') === '1' && [localStorage, sessionStorage].some((storage) => storage.getItem('btech-must-change-password') === 'true')
  const sessionProfileIncomplete = [localStorage, sessionStorage].some((storage) => storage.getItem('btech-profile-completed') === 'false')
  const sessionRole = getUserRole()
  const isStudent = sessionRole === ROLES.STUDENT
  const [profile, setProfile] = useState(null)
  const isSuperAdmin = hasSuperAdminRole(profile)
  const isCollegeAdmin = !isSuperAdmin && (sessionRole === ROLES.ADMIN ||
    /^(?:admin(?:istrator)?|college[_ -]*admin(?:istrator)?)$/i.test(String(profile?.role || '').trim()))
  const addressOptional = isSuperAdmin || isCollegeAdmin
  const minAge = isStudent ? 15 : 18
  const maxDobDate = new Date()
  maxDobDate.setFullYear(maxDobDate.getFullYear() - minAge)
  const maxDob = `${maxDobDate.getFullYear()}-${String(maxDobDate.getMonth() + 1).padStart(2, '0')}-${String(maxDobDate.getDate()).padStart(2, '0')}`
  const [departments, setDepartments] = useState([])
  const [designationOptions, setDesignationOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useToastState(null, 'success')
  const [editOpen, setEditOpen] = useState(false)
  const [detailsExpanded, setDetailsExpanded] = useState(true)
  const [setupDismissed, setSetupDismissed] = useState(false)
  const [editForm, setEditForm] = useState(emptyForm)
  const [initialForm, setInitialForm] = useState(emptyForm)
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false)
  const [errors, setErrors] = useState(emptyErrors)
  const [saving, setSaving] = useState(false)
  const [pincodeStatus, setPincodeStatus] = useState({ current: '', permanent: '' })
  const [resolvedStates, setResolvedStates] = useState({ current: '', permanent: '' })
  const closeButtonRef = useRef(null)
  const closeEditRef = useRef(null)
  const mandatorySetup = !passwordSetupPending && (profile?.profileCompleted === false || (forceProfileSetup && profile?.profileCompleted == null && sessionProfileIncomplete))

  const loadProfile = async () => {
    setLoading(true); setFeedback(null)
    try {
      const loadedProfile = await profileApi.getProfile()
      const completed = loadedProfile.profileCompleted === true ||
        (!passwordSetupPending && await confirmPlatformProfile(loadedProfile))
      setProfile(completed ? { ...loadedProfile, profileCompleted: true } : loadedProfile)
      if (completed) {
        authenticatedStorage()?.setItem('btech-profile-completed', 'true')
        if (queryParams.get('profileSetup') === '1') navigate('/my-profile', { replace: true })
      }
    }
    catch (error) { setProfile(null); setFeedback({ type: 'error', message: profileErrorMessage(error, 'Unable to load profile information.') }) }
    finally { setLoading(false) }
  }
  useEffect(() => { loadProfile() }, [])
  useEffect(() => {
    let active = true
    const collegeId = profile?.collegeId || localStorage.getItem('btech-user-college-id') || sessionStorage.getItem('btech-user-college-id')
    getDepartments()
      .then((response) => {
        const rows = response?.data?.data ?? response?.data ?? response
        if (active) setDepartments(Array.isArray(rows) ? rows.filter((item) => String(item.status ?? 'Active').toLowerCase() !== 'inactive' && (!collegeId || String(item.collegeId ?? item.college_id) === String(collegeId))) : [])
      })
      .catch(() => { if (active) setDepartments([]) })
    return () => { active = false }
  }, [profile?.collegeId])
  useEffect(() => {
    let active = true
    const collegeId = profile?.collegeId || localStorage.getItem('btech-user-college-id') || sessionStorage.getItem('btech-user-college-id')
    setDesignationOptions([])
    if (!collegeId) return () => { active = false }
    accessGovernance.bootstrap(collegeId).then(data => {
      if (!active) return
      const values = (Array.isArray(data?.designations) ? data.designations : [])
        .filter(row => !['inactive', 'disabled', 'deleted'].includes(String(row.status ?? 'Active').trim().toLowerCase()))
        .map(row => row.title ?? row.name ?? row.designationName ?? '')
        .filter(Boolean)
      setDesignationOptions([...new Set(values)])
    }).catch(() => { if (active) setDesignationOptions([]) })
    return () => { active = false }
  }, [profile?.collegeId])
  useEffect(() => {
    if (feedback?.type !== 'success') return undefined
    const timer = setTimeout(() => setFeedback(null), 2000)
    return () => clearTimeout(timer)
  }, [feedback, setFeedback])

  const openEdit = () => { const snapshot = { ...emptyForm, fullName: profile.fullName || '', email: profile.email || '', mobile: profile.mobile || '', dateOfBirth: profile.dateOfBirth ? String(profile.dateOfBirth).slice(0, 10) : '', gender: profile.gender || '', departmentId: profile.departmentId || '', designation: profile.designation || '', collegeType: profile.collegeType || '', universityName: profile.universityName || '', collegeEmail: profile.collegeEmail || '', collegeMobile: profile.collegeMobile || '', collegePhone: profile.collegePhone || '', collegeAddressLine1: profile.collegeAddressLine1 || '', collegeAddressLine2: profile.collegeAddressLine2 || '', collegeCity: profile.collegeCity || '', collegeDistrict: profile.collegeDistrict || '', collegeState: profile.collegeState || '', collegeCountry: profile.collegeCountry || '', collegePincode: profile.collegePincode || '', collegeWebsite: profile.collegeWebsite || '', houseNumber: profile.houseNumber || '', address: profile.address || '', permanentHouseNumber: profile.permanentHouseNumber || '', permanentAddress: profile.permanentAddress || '', sameAsCurrentAddress: false, pincode: profile.pincode || profile.postalCode || '', city: profile.city || '', district: profile.district || '', state: profile.state || '', permanentPincode: profile.permanentPincode || '', permanentCity: profile.permanentCity || '', permanentDistrict: profile.permanentDistrict || '', permanentState: profile.permanentState || '', bio: profile.bio || '', aadhaarNumber: profile.aadhaarNumber || '', panNumber: profile.panNumber || '', bankName: profile.bankName || '', bankAccountNumber: profile.bankAccountNumber || '', ifscCode: profile.ifscCode || '', uanNumber: profile.uanNumber || '', pfNumber: profile.pfNumber || '' }; setEditForm(snapshot); setInitialForm(snapshot); setDiscardConfirmOpen(false); setErrors({}); setPincodeStatus({ current: '', permanent: '' }); setResolvedStates({ current: '', permanent: '' }); setFeedback(null); setEditOpen(true) }
  useEffect(() => {
    if (mandatorySetup && profile && !editOpen && !setupDismissed) openEdit()
  }, [mandatorySetup, profile, editOpen, setupDismissed])
  const hasUnsavedChanges = Object.keys(emptyForm).some((key) => editForm[key] !== initialForm[key])
  const performCloseEdit = () => {
    if (saving) return
    if (mandatorySetup) setSetupDismissed(true)
    setDiscardConfirmOpen(false)
    setEditOpen(false)
    setErrors({})
    setPincodeStatus({ current: '', permanent: '' })
    setResolvedStates({ current: '', permanent: '' })
    setEditForm(emptyForm)
    setInitialForm(emptyForm)
  }
  const closeEdit = () => {
    if (saving) return
    if (hasUnsavedChanges && !discardConfirmOpen) {
      setDiscardConfirmOpen(true)
      return
    }
    performCloseEdit()
  }
  closeEditRef.current = closeEdit
  useEffect(() => {
    if (!editOpen) return undefined
    closeButtonRef.current?.focus()
    const onKeyDown = (event) => { if (event.key === 'Escape') closeEditRef.current?.() }
    document.body.style.overflow = 'hidden'
    document.querySelectorAll('.profile-edit-dialog input[name="fullName"]').forEach((input) => { input.readOnly = false; input.removeAttribute('aria-readonly') })
    window.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKeyDown) }
  }, [editOpen])
  const update = async (event) => {
    setDiscardConfirmOpen(false)
    const name = event.target.name
    const pinField = ['pincode', 'permanentPincode'].includes(name)
    const value = event.target.type === 'checkbox' ? event.target.checked : name === 'mobile' || pinField ? event.target.value.replace(/\D/g, '').slice(0, pinField ? 6 : 10) : ['panNumber', 'ifscCode'].includes(name) ? event.target.value.toUpperCase() : name === 'aadhaarNumber' || name === 'uanNumber' ? event.target.value.replace(/\D/g, '').slice(0, 12) : event.target.value
    let next = { ...editForm, [name]: value }
    let nextResolvedStates = resolvedStates
    if (name === 'sameAsCurrentAddress') {
      next = value ? { ...next, permanentHouseNumber: next.houseNumber, permanentAddress: next.address, permanentPincode: next.pincode, permanentCity: next.city, permanentDistrict: next.district, permanentState: next.state } : { ...next, permanentHouseNumber: '', permanentAddress: '', permanentPincode: '', permanentCity: '', permanentDistrict: '', permanentState: '' }
      setPincodeStatus((current) => ({ ...current, permanent: '' }))
      nextResolvedStates = { ...resolvedStates, permanent: value ? resolvedStates.current : '' }
      setResolvedStates(nextResolvedStates)
    }
    if (next.sameAsCurrentAddress) {
      const map = { houseNumber: 'permanentHouseNumber', address: 'permanentAddress', pincode: 'permanentPincode', city: 'permanentCity', district: 'permanentDistrict', state: 'permanentState' }
      if (map[name]) next[map[name]] = value
      if (name === 'state') {
        nextResolvedStates = { ...nextResolvedStates, permanent: nextResolvedStates.current }
      }
    }
    if (pinField) {
      const key = name === 'pincode' ? 'current' : 'permanent'
      nextResolvedStates = { ...nextResolvedStates, [key]: '', ...(name === 'pincode' && next.sameAsCurrentAddress ? { permanent: '' } : {}) }
      setResolvedStates(nextResolvedStates)
    }
    setEditForm(next)
    setErrors(validate(next, addressOptional, minAge, nextResolvedStates))
    setFeedback(null)
    if (pinField) {
      const key = name === 'pincode' ? 'current' : 'permanent'
      setPincodeStatus((current) => ({ ...current, [key]: '' }))
      if (/^\d{6}$/.test(value)) {
        setPincodeStatus((current) => ({ ...current, [key]: 'Finding location...' }))
        try {
          const location = await lookupIndianPincode(value)
          const resolvedStateName = String(location?.state || '').trim()
          const updatedResolved = { ...nextResolvedStates, [key]: resolvedStateName, ...(name === 'pincode' && next.sameAsCurrentAddress ? { permanent: resolvedStateName } : {}) }
          setResolvedStates(updatedResolved)
          setEditForm((current) => {
            const updatedForm = name === 'pincode'
              ? { ...current, ...location, ...(current.sameAsCurrentAddress ? { permanentPincode: value, permanentCity: location.city || '', permanentDistrict: location.district || '', permanentState: location.state || '' } : {}) }
              : { ...current, permanentCity: location.city || '', permanentDistrict: location.district || '', permanentState: location.state || '' }
            setErrors(validate(updatedForm, addressOptional, minAge, updatedResolved))
            return updatedForm
          })
          setPincodeStatus((current) => ({ ...current, [key]: 'City, district and state filled automatically.' }))
        } catch (error) {
          setPincodeStatus((current) => ({ ...current, [key]: error.message || 'PIN lookup failed. Enter the location manually.' }))
        }
      }
    }
  }
  const save = async (event) => {
    event.preventDefault(); const nextErrors = validate(editForm, addressOptional, minAge, resolvedStates); setErrors(nextErrors); if (saving) return; if (Object.keys(nextErrors).length) { const field = Object.keys(nextErrors)[0]; setFeedback({ type: 'error', message: `${profileFieldLabel(field)}: ${nextErrors[field]}` }); return }
    setSaving(true); setFeedback(null)
    try {
      const savedProfile = await profileApi.updateProfile(editForm, { clearBlankAddresses: isCollegeAdmin, initialOrganization: isCollegeAdmin ? initialForm : undefined })
      const updatedProfile = await profileApi.getProfile({ fresh: true })
      const comparable = (field, value) => {
        const text = String(value ?? '').trim().replace(/\r\n?/g, '\n')
        if (field === 'dateOfBirth') return text.slice(0, 10)
        if (['email', 'collegeEmail', 'panNumber', 'ifscCode'].includes(field)) return text.toUpperCase()
        return text
      }
      const mismatches = Object.keys(initialForm).filter(field =>
        field !== 'sameAsCurrentAddress' && editForm[field] !== initialForm[field] &&
        comparable(field, updatedProfile[field]) !== comparable(field, editForm[field]))
      if (mismatches.length) {
        setFeedback({ type: 'error', message: `Could not confirm changes to ${mismatches.map(profileFieldLabel).join(', ')}. Please review these fields.` })
        return
      }
      const completion = updatedProfile.profileCompleted ?? savedProfile?.profileCompleted
      const profileSetupComplete = completion === true || (mandatorySetup && await confirmPlatformProfile(updatedProfile))
      if (mandatorySetup && !profileSetupComplete) {
        setProfile({ ...updatedProfile, profileCompleted: completion ?? profile.profileCompleted })
        setFeedback({ type: 'error', message: 'Your profile was saved. Setup completion could not be confirmed. Try again or contact your administrator if the issue continues.' })
        return
      }
      setProfile({ ...updatedProfile, profileCompleted: profileSetupComplete ? true : completion })
      setEditOpen(false)
      const authStorage = authenticatedStorage()
      authStorage?.setItem('btech-user-name', String(updatedProfile.fullName || '').trim())
      if (profileSetupComplete) {
        authStorage?.setItem('btech-profile-completed', 'true')
        if (mandatorySetup) navigate('/dashboard', { replace: true })
      }
      window.dispatchEvent(new CustomEvent('btech-profile-updated', { detail: { fullName: updatedProfile.fullName || '' } }))
      setFeedback({ type: 'success', message: mandatorySetup ? 'Profile saved successfully. Your account setup is complete.' : 'Profile updated successfully.' })
      window.setTimeout(() => setFeedback(null), 2000)
    } catch (error) {
      const fieldErrors = Object.entries(error.validationErrors || {}).reduce((result, [field, messages]) => {
        const key = field.charAt(0).toLowerCase() + field.slice(1)
        const message = Array.isArray(messages) ? messages[0] : messages
        if (typeof message === 'string' && key in editForm) result[key] = message
        return result
      }, {})
      if (Object.keys(fieldErrors).length) setErrors((current) => ({ ...current, ...fieldErrors }))
      const firstField = Object.keys(fieldErrors)[0]
      const fieldMessage = firstField && !/\/api\/v\d+|\b(?:GET|POST|PUT|PATCH|DELETE)\b/i.test(fieldErrors[firstField]) ? `${profileFieldLabel(firstField)}: ${fieldErrors[firstField]}` : null
      const message = fieldMessage || (error.status === 401 ? 'Your session has expired. Please sign in again.' : error.status === 409 ? 'This email address or mobile number is already linked to another account. Use a unique email and mobile number.' : error.status === 400 || error.status === 422 ? 'Please review the highlighted profile details.' : error.status >= 500 ? 'Profile update is temporarily unavailable.' : 'Unable to save your profile. Please try again.')
      setFeedback({ type: 'error', message })
    } finally { setSaving(false) }
  }
  const logout = () => { signOut(); navigate('/login', { replace: true }) }

  if (loading) return <Layout title="My Profile"><main className="profile-page" data-export-record><div className="profile-state" role="status"><span className="profile-spinner" aria-hidden="true" /><h2>Loading your profile</h2></div></main></Layout>
  if (!profile) return <Layout title="My Profile"><main className="profile-page" data-export-record><div className="profile-state error"><section className="profile-error-card" role="alert"><h2>Profile unavailable</h2><p>{feedback?.message || 'Unable to load profile information.'}</p><button type="button" className="profile-button" onClick={loadProfile}>Try Again</button></section></div></main></Layout>

  const role = isStudent ? 'Student' : roleName(sessionRole ? getUserRoleDisplayName() : profile.role)
  const photo = profilePhotoUrl(profile.profileImagePath)
  const status = display(profile.status)

  return <Layout title="My Profile"><main className="profile-page account-profile" data-export-record>
    <header className="account-profile-heading">
      <h1>My Profile</h1>
      <div className="account-profile-actions">
        {mandatorySetup ? <>
          {!editOpen && <button type="button" className="profile-button secondary" onClick={logout}><FiLogOut aria-hidden="true" /> Log out</button>}
          <button type="button" className="profile-button" onClick={openEdit}>Complete profile</button>
        </> : <>
          {showLogout && <button type="button" className="profile-button secondary profile-signout" onClick={logout}><FiLogOut aria-hidden="true" /> Sign out</button>}
          <button type="button" className="profile-button" onClick={openEdit}><FiEdit2 aria-hidden="true" /> Edit Profile</button>
        </>}
      </div>
    </header>
    {feedback && !editOpen
      ? <div className={`profile-feedback ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</div>
      : mandatorySetup && <div className="profile-feedback account-profile-setup" role="status">Complete your profile setup to continue.</div>}
    <section className="account-profile-summary" aria-labelledby="account-profile-name">
      <div className="account-profile-banner">
        <div className="account-profile-avatar" aria-hidden="true">
          {initials(profile.fullName)}
          {photo && <img key={photo} src={photo} alt="" onError={event => { event.currentTarget.hidden = true }} />}
        </div>
        <div className="account-profile-identity">
          <h2 id="account-profile-name">{display(profile.fullName)}</h2>
          {display(profile.email) !== '-' && <p>{profile.email}</p>}
          {role && <span className="account-profile-role"><FiShield aria-hidden="true" />{role}</span>}
        </div>
        <button type="button" className="account-profile-toggle" aria-controls="profile-details" aria-expanded={detailsExpanded} onClick={() => setDetailsExpanded(expanded => !expanded)}>
          {detailsExpanded ? 'Hide details' : 'Show details'} <FiChevronDown aria-hidden="true" />
        </button>
      </div>
      {!isSuperAdmin && <dl className="account-profile-facts">
        <Detail icon={FiHash} label={isStudent ? 'Admission Number' : 'Employee ID'} value={isStudent ? profile.admissionNumber || profile.identifier : profile.identifier || profile.id} />
        <Detail icon={isStudent ? FiBookOpen : FiClock} label={isStudent ? 'Course / Branch' : 'Last Login'} value={isStudent ? [profile.course, profile.branch].filter(Boolean).join(' - ') : formatLastLogin(profile.lastLoginAt)} />
        <div>
          <dt><FiActivity aria-hidden="true" />Account Status</dt>
          {status === '-' ? <dd className="account-profile-missing">Not provided</dd> : <dd><StatusBadge value={status} /></dd>}
        </div>
      </dl>}
    </section>
    <div id="profile-details" className="account-profile-details" hidden={!detailsExpanded}>
      <DetailSection icon={FiUser} title="Personal Information" fullWidth={isSuperAdmin}>
        <dl className="account-profile-fields">
          <Detail label="Full Name" value={profile.fullName} />
          <Detail label="Email Address" value={profile.email} />
          <Detail label="Mobile Number" value={profile.mobile} />
          <Detail label="Gender" value={profile.gender} />
          {isSuperAdmin ? <>
            <Detail label="ID" value={profile.identifier || profile.id} />
            <Detail label="Role" value={role} />
          </> : <Detail label="Date of Birth" value={formatDateOnly(profile.dateOfBirth)} />}
        </dl>
      </DetailSection>
      {!isSuperAdmin && <>
        <DetailSection icon={isStudent ? FiBookOpen : FiShield} title={isStudent ? 'Academic Information' : 'Institutional Details'}>
          <dl className="account-profile-fields">
            {isStudent ? <>
              <Detail label="Admission Number" value={profile.admissionNumber || profile.identifier} />
              <Detail label="Registration Number" value={profile.registrationNumber} />
              <Detail label="Roll Number" value={profile.rollNumber} />
              <Detail label="Department" value={profile.department} />
              <Detail label="Course" value={profile.course || profile.designation} />
              <Detail label="Branch" value={profile.branch} />
              <Detail label="Academic Year" value={profile.academicYear || profile.batch} />
              <Detail label="Semester / Section" value={[profile.semester, profile.section && `Section ${profile.section}`].filter(Boolean).join(' - ')} />
            </> : <>
              <Detail label="Employee ID" value={profile.identifier || profile.id} />
              <Detail label="College Name" value={profile.collegeName || profile.assignedOrganization?.collegeName} />
              <Detail label="Assigned Role" value={role} />
              <Detail label="Department" value={profile.department} />
              <Detail label="Designation / Course" value={profile.designation} />
            </>}
          </dl>
        </DetailSection>
        <DetailSection icon={FiMapPin} title="Address & Bio" fullWidth>
          <div className="account-profile-addresses">
            <AddressCard title="Current Address" houseNumber={profile.houseNumber} address={profile.address} city={profile.city} district={profile.district} state={profile.state} pincode={profile.pincode || profile.postalCode} />
            <AddressCard title="Permanent Address" houseNumber={profile.permanentHouseNumber} address={profile.permanentAddress} city={profile.permanentCity} district={profile.permanentDistrict} state={profile.permanentState} pincode={profile.permanentPincode} />
            <dl className="account-profile-bio"><Detail label="About Me" value={profile.bio} /></dl>
          </div>
        </DetailSection>
        {!isStudent && <DetailSection icon={FiCreditCard} title="Bank, Identity & PF Details" fullWidth>
          <dl className="account-profile-fields">
            <Detail label="Aadhaar Number" value={profile.aadhaarNumber} />
            <Detail label="PAN Number" value={profile.panNumber} />
            <Detail label="Bank Name" value={profile.bankName} />
            <Detail label="Bank Account Number" value={profile.bankAccountNumber} />
            <Detail label="IFSC Code" value={profile.ifscCode} />
            <Detail label="UAN Number" value={profile.uanNumber} />
            <Detail label="PF Number" value={profile.pfNumber} />
          </dl>
        </DetailSection>}
      </>}
    </div>
    {editOpen && <div className={`profile-modal${isSuperAdmin ? ' profile-superadmin-modal' : ''}`} onMouseDown={(event) => event.target === event.currentTarget && closeEdit()}><section data-no-export className="profile-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title"><header>
      <div className="profile-dialog-title">
        <h2 id="profile-edit-title">{mandatorySetup ? 'Complete Your Profile' : 'Edit Profile'}</h2>
        {!mandatorySetup && <span>Update your personal and contact information.</span>}
      </div>
      <div className="profile-dialog-header-actions">
        {mandatorySetup && <button type="button" className="profile-button secondary" onClick={logout} disabled={saving}><FiLogOut aria-hidden="true" /> Log out</button>}
        <button ref={closeButtonRef} disabled={saving} type="button" className="profile-modal-close" onClick={closeEdit} aria-label="Close edit profile dialog"><FiX aria-hidden="true" /></button>
      </div>
    </header>
    <form onSubmit={save} noValidate><fieldset><legend>Personal Information</legend><div className="profile-edit-grid"><label><span>Full Name <b className="profile-required">*</b></span><input name="fullName" value={editForm.fullName} onChange={update} aria-invalid={Boolean(errors.fullName)} />{errors.fullName && <small role="alert">{errors.fullName}</small>}</label><label><span>Email Address <b className="profile-required">*</b></span><input name="email" type="email" value={editForm.email} onChange={update} aria-invalid={Boolean(errors.email)} />{errors.email && <small role="alert">{errors.email}</small>}</label><label><span>Mobile Number <b className="profile-required">*</b></span><input name="mobile" inputMode="numeric" value={editForm.mobile} onChange={update} aria-invalid={Boolean(errors.mobile)} />{errors.mobile && <small role="alert">{errors.mobile}</small>}</label><label>Gender<ProjectSelect name="gender" value={editForm.gender} onChange={update}><option value="">Select gender</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></ProjectSelect></label><label>Date of Birth<input name="dateOfBirth" type="date" max={maxDob} value={editForm.dateOfBirth} onChange={update} aria-invalid={Boolean(errors.dateOfBirth)} />{errors.dateOfBirth && <small role="alert">{errors.dateOfBirth}</small>}</label></div></fieldset><fieldset><legend>Payroll &amp; Identity Details</legend><div className="profile-edit-grid"><label><span>Aadhaar Number</span><input name="aadhaarNumber" inputMode="numeric" maxLength={12} value={editForm.aadhaarNumber} onChange={update} aria-invalid={Boolean(errors.aadhaarNumber)} />{errors.aadhaarNumber && <small role="alert">{errors.aadhaarNumber}</small>}</label><label><span>PAN Number</span><input name="panNumber" maxLength={10} value={editForm.panNumber} onChange={update} aria-invalid={Boolean(errors.panNumber)} />{errors.panNumber && <small role="alert">{errors.panNumber}</small>}</label><label><span>Bank Name</span><ProjectSelect name="bankName" value={editForm.bankName} onChange={update} aria-invalid={Boolean(errors.bankName)}><option value="">Select bank</option>{editForm.bankName && !["State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Punjab National Bank", "Bank of Baroda", "Canara Bank", "Union Bank of India", "Indian Bank", "Central Bank of India", "Bank of India", "Kotak Mahindra Bank", "IndusInd Bank", "IDFC FIRST Bank", "Yes Bank"].includes(editForm.bankName) && <option value={editForm.bankName}>{editForm.bankName}</option>}<option>State Bank of India</option><option>HDFC Bank</option><option>ICICI Bank</option><option>Axis Bank</option><option>Punjab National Bank</option><option>Bank of Baroda</option><option>Canara Bank</option><option>Union Bank of India</option><option>Indian Bank</option><option>Central Bank of India</option><option>Bank of India</option><option>Kotak Mahindra Bank</option><option>IndusInd Bank</option><option>IDFC FIRST Bank</option><option>Yes Bank</option></ProjectSelect>{errors.bankName && <small role="alert">{errors.bankName}</small>}</label><label><span>Bank Account Number</span><input name="bankAccountNumber" inputMode="numeric" maxLength={60} value={editForm.bankAccountNumber} onChange={update} aria-invalid={Boolean(errors.bankAccountNumber)} />{errors.bankAccountNumber && <small role="alert">{errors.bankAccountNumber}</small>}</label><label><span>IFSC Code</span><input name="ifscCode" maxLength={11} value={editForm.ifscCode} onChange={update} aria-invalid={Boolean(errors.ifscCode)} />{errors.ifscCode && <small role="alert">{errors.ifscCode}</small>}</label><label><span>UAN Number</span><input name="uanNumber" inputMode="numeric" maxLength={12} value={editForm.uanNumber} onChange={update} aria-invalid={Boolean(errors.uanNumber)} />{errors.uanNumber && <small role="alert">{errors.uanNumber}</small>}</label><label><span>PF Number</span><input name="pfNumber" maxLength={30} value={editForm.pfNumber} onChange={update} aria-invalid={Boolean(errors.pfNumber)} />{errors.pfNumber && <small role="alert">{errors.pfNumber}</small>}</label></div></fieldset><fieldset><legend>Assigned Organization</legend><div className="profile-edit-grid"><p className="profile-readonly-note">College: {display(profile.collegeName)} · Role: {display(role)}. College name, role, and identity are system-managed; complete the college details below.</p><label><span>College Type</span><input name="collegeType" value={editForm.collegeType} onChange={update} aria-invalid={Boolean(errors.collegeType)} placeholder="e.g. Engineering" />{errors.collegeType && <small role="alert">{errors.collegeType}</small>}</label><label><span>University Name</span><input name="universityName" value={editForm.universityName} onChange={update} aria-invalid={Boolean(errors.universityName)} placeholder="Enter university name" />{errors.universityName && <small role="alert">{errors.universityName}</small>}</label><label><span>College Email</span><input type="email" name="collegeEmail" value={editForm.collegeEmail} onChange={update} aria-invalid={Boolean(errors.collegeEmail)} placeholder="Enter official email" />{errors.collegeEmail && <small role="alert">{errors.collegeEmail}</small>}</label><label><span>College Mobile</span><input name="collegeMobile" inputMode="numeric" maxLength={10} value={editForm.collegeMobile} onChange={update} aria-invalid={Boolean(errors.collegeMobile)} placeholder="Enter mobile number" />{errors.collegeMobile && <small role="alert">{errors.collegeMobile}</small>}</label><label><span>College Phone</span><input name="collegePhone" inputMode="tel" maxLength={16} value={editForm.collegePhone} onChange={update} aria-invalid={Boolean(errors.collegePhone)} placeholder="Enter phone number" />{errors.collegePhone && <small role="alert">{errors.collegePhone}</small>}</label><label><span>Website</span><input name="collegeWebsite" value={editForm.collegeWebsite} onChange={update} aria-invalid={Boolean(errors.collegeWebsite)} placeholder="https://" />{errors.collegeWebsite && <small role="alert">{errors.collegeWebsite}</small>}</label><label className="profile-edit-wide"><span>Address Line 1</span><input name="collegeAddressLine1" value={editForm.collegeAddressLine1} onChange={update} placeholder="College street address" /></label><label className="profile-edit-wide"><span>Address Line 2</span><input name="collegeAddressLine2" value={editForm.collegeAddressLine2} onChange={update} placeholder="Area / landmark (optional)" /></label><label><span>City</span><input name="collegeCity" value={editForm.collegeCity} onChange={update} aria-invalid={Boolean(errors.collegeCity)} />{errors.collegeCity && <small role="alert">{errors.collegeCity}</small>}</label><label><span>District</span><input name="collegeDistrict" value={editForm.collegeDistrict} onChange={update} aria-invalid={Boolean(errors.collegeDistrict)} />{errors.collegeDistrict && <small role="alert">{errors.collegeDistrict}</small>}</label><label><span>State</span><input name="collegeState" value={editForm.collegeState} onChange={update} aria-invalid={Boolean(errors.collegeState)} />{errors.collegeState && <small role="alert">{errors.collegeState}</small>}</label><label><span>Country</span><input name="collegeCountry" value={editForm.collegeCountry} onChange={update} aria-invalid={Boolean(errors.collegeCountry)} />{errors.collegeCountry && <small role="alert">{errors.collegeCountry}</small>}</label><label><span>PIN Code</span><input name="collegePincode" inputMode="numeric" maxLength={6} value={editForm.collegePincode} onChange={update} aria-invalid={Boolean(errors.collegePincode)} placeholder="Enter PIN code" />{errors.collegePincode && <small role="alert">{errors.collegePincode}</small>}</label><label><span>Department</span><ProjectSelect name="departmentId" value={editForm.departmentId} onChange={update}><option value="">Select department</option>{departments.map((row) => { const id = row.departmentId ?? row.id ?? row.DepartmentId; const name = row.departmentName ?? row.name ?? row.DepartmentName; return <option key={id} value={id}>{name}</option> })}</ProjectSelect></label><label><span>{isStudent ? 'Course' : 'Designation'}</span>{isStudent ? <input name="designation" value={editForm.designation} onChange={update} placeholder="Enter course" /> : <ProjectSelect name="designation" value={editForm.designation} onChange={update} disabled={!designationOptions.length}><option value="">Select designation</option>{designationOptions.map(value => <option key={value} value={value}>{value}</option>)}</ProjectSelect>}</label></div></fieldset><fieldset><legend>Address &amp; Bio</legend><div className="profile-edit-grid"><div className="profile-address-heading profile-edit-wide">Current Address</div><label><span>House No {!addressOptional && <b className="profile-required">*</b>}</span><input name="houseNumber" value={editForm.houseNumber} onChange={update} aria-invalid={Boolean(errors.houseNumber)} placeholder="Enter house number" />{errors.houseNumber && <small role="alert">{errors.houseNumber}</small>}</label><label className="profile-edit-wide"><span>Address {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><textarea name="address" value={editForm.address} onChange={update} placeholder="Enter street, locality and landmark" /></label><label><span>PIN Code {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="pincode" inputMode="numeric" value={editForm.pincode} onChange={update} aria-invalid={Boolean(errors.pincode)} placeholder="Enter 6-digit PIN code" />{errors.pincode && <small role="alert">{errors.pincode}</small>}{pincodeStatus.current && <small className="profile-pin-status">{pincodeStatus.current}</small>}</label><label><span>City / Block {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="city" value={editForm.city} onChange={update} aria-invalid={Boolean(errors.city)} placeholder="Enter city or block" />{errors.city && <small role="alert">{errors.city}</small>}</label><label><span>District {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="district" value={editForm.district} onChange={update} aria-invalid={Boolean(errors.district)} placeholder="Enter district" />{errors.district && <small role="alert">{errors.district}</small>}</label><label><span>State {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="state" value={editForm.state} onChange={update} aria-invalid={Boolean(errors.state)} placeholder="Enter state" />{errors.state && <small role="alert">{errors.state}</small>}</label><div className="profile-address-heading profile-edit-wide">Permanent Address</div><label className="profile-same-address profile-edit-wide"><input type="checkbox" name="sameAsCurrentAddress" checked={editForm.sameAsCurrentAddress} onChange={update} /><span>Same as Current Address</span></label><label><span>House No {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="permanentHouseNumber" value={editForm.permanentHouseNumber} onChange={update} placeholder="Enter permanent house number" /></label><label className="profile-edit-wide"><span>Address {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><textarea name="permanentAddress" value={editForm.permanentAddress} onChange={update} placeholder="Enter permanent address" /></label><label><span>PIN Code {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="permanentPincode" inputMode="numeric" value={editForm.permanentPincode} onChange={update} aria-invalid={Boolean(errors.permanentPincode)} placeholder="Enter 6-digit PIN code" />{errors.permanentPincode && <small role="alert">{errors.permanentPincode}</small>}{pincodeStatus.permanent && <small className="profile-pin-status">{pincodeStatus.permanent}</small>}</label><label><span>City / Block {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="permanentCity" value={editForm.permanentCity} onChange={update} aria-invalid={Boolean(errors.permanentCity)} placeholder="Enter city or block" />{errors.permanentCity && <small role="alert">{errors.permanentCity}</small>}</label><label><span>District {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="permanentDistrict" value={editForm.permanentDistrict} onChange={update} aria-invalid={Boolean(errors.permanentDistrict)} placeholder="Enter district" />{errors.permanentDistrict && <small role="alert">{errors.permanentDistrict}</small>}</label><label><span>State {!addressOptional && <b className="profile-required" aria-hidden="true">*</b>}</span><input name="permanentState" value={editForm.permanentState} onChange={update} aria-invalid={Boolean(errors.permanentState)} placeholder="Enter state" />{errors.permanentState && <small role="alert">{errors.permanentState}</small>}</label><label className="profile-edit-wide">About Me<textarea name="bio" value={editForm.bio} onChange={update} placeholder="Tell us about yourself" /></label></div></fieldset><div className="profile-readonly-note"><FiShield /> Employee ID, role, status, last login, and other system-managed details cannot be edited.</div>{feedback?.type === 'error' && <p className="profile-form-error" role="alert">{feedback.message}</p>}{discardConfirmOpen && <div className="profile-form-error" role="alertdialog" aria-label="Discard unsaved changes" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: '#fffbeb', borderColor: '#f59e0b', color: '#92400e' }}><span>You have unsaved changes. Discard them or continue editing?</span><div style={{ display: 'flex', gap: '8px' }}><button type="button" className="profile-button secondary" onClick={() => setDiscardConfirmOpen(false)}>Continue Editing</button><button type="button" className="profile-button" onClick={performCloseEdit}>Discard Changes</button></div></div>}<footer><button type="button" className="profile-button secondary" onClick={closeEdit} disabled={saving}>Cancel</button><button type="submit" className="profile-button" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button></footer></form></section></div>}
  </main></Layout>
}

return { default: MyProfile }
})()

// Settings screen and private helpers.
const SettingsScreen = (() => {
const Navigate = react_router_domImports_Navigate

// Preserve existing bookmarks; workspace selection now lives in the shell.
function Settings() {
  return <GlobalSettings />
}

return { default: Settings }
})()

export const MyProfile = MyProfileScreen.default
export const Settings = SettingsScreen.default
export default MyProfile
