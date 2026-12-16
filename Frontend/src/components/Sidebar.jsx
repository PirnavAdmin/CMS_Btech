import { useEffect, useMemo, useRef, useState } from 'react'
import PlatformLogo from './PlatformLogo.jsx'
import { useLocation } from 'react-router-dom'
import { FiChevronLeft, FiChevronRight, FiX } from 'react-icons/fi'
import { navigationGroups, unavailableNavigationGroups, activeSidebarEntry, PLATFORM_SIDEBAR_ENTRIES } from '../config/sidebarNavigation.js'
import SidebarNavigation from './navigation/SidebarNavigation.jsx'
import { MODULE_REGISTRY } from '../config/moduleRegistry.js'
import { adminWorkspaceForModule, groupAdminWorkspaces } from '../config/adminWorkspaces.js'
import useSidebarAccess from '../hooks/useSidebarAccess.js'
import { getUserRole, getAccessToken, getUserCollegeId } from '../auth/auth'
import { profileApi } from '../api/apiEndpoints.js'
import { ROLES } from '../auth/roles.js'
import { fetchCollegeLogo, getCollegeById, getCollegeLogoUrl, isBackendCollegeLogo, unwrapCollegeRecord } from '../auth/collegeApi'
import { collegeLogoValue } from '../utils/collegeLogo'
import { useLanguage } from '../context/LanguageContext.jsx'
import { useAcademic } from '../context/AcademicContext'
import { COLLEGE_BRANDING_EVENT, readCollegeBranding } from '../utils/collegeBranding'
import './Sidebar.css'

function PlatformBrandMark({ platformMode }) {
  const fallback = <svg viewBox="0 0 36 36" focusable="false">
    <path d="M10 29V8h9.1c6.1 0 9.4 3.1 9.4 8s-3.3 8-9.4 8H15v5h-5Zm5-9h4c3.1 0 4.6-1.3 4.6-4s-1.5-4-4.6-4h-4v8Z" fill="currentColor" />
    <circle cx="27.5" cy="27.5" r="2.5" fill="currentColor" />
  </svg>
  return platformMode ? <PlatformLogo fallback={fallback} /> : fallback
}

export default function Sidebar({ open = false, onClose = () => {}, collapsed = false, onToggleCollapse = () => {} }) {
  const { t } = useLanguage()
  const userRole = getUserRole()
  const { pathname } = useLocation()
  const navigationRef = useRef(null)
  const { selectedCollegeId, selectedCollege, loading: collegeLoading = false, collegeAccess = null } = useAcademic()
  const [collegeBrandLogo, setCollegeBrandLogo] = useState('')
  const [facultyBrandLogo, setFacultyBrandLogo] = useState('')
  const { status, access } = useSidebarAccess({ token: getAccessToken(), collegeId: selectedCollegeId, collegeLoading, providedAccess: collegeAccess })
  const platformMode = userRole === ROLES.SUPER_ADMIN && status === 'ready' && access?.isSuperAdmin === true
  const normalizedRole = String(userRole || '').toLowerCase().replace(/[\s-]+/g, '_')
  const showCollegeBrand = status === 'ready' && ['admin', 'college_admin', 'collegeadmin'].includes(normalizedRole) && access?.isSuperAdmin !== true
  const collegeName = selectedCollege?.collegeName || selectedCollege?.name || selectedCollege?.CollegeName || 'College'
  const collegeCode = selectedCollege?.collegeCode || selectedCollege?.code || selectedCollege?.CollegeCode || ''
  const collegeLogoUrl = getCollegeLogoUrl(selectedCollegeId, collegeLogoValue(selectedCollege), [collegeCode, collegeName])
  useEffect(() => {
    if (normalizedRole !== 'faculty') return undefined
    let active = true
    let objectUrl = ''
    setFacultyBrandLogo('')
    profileApi.getProfile().then(async profile => {
      const collegeId = String(profile.collegeId || getUserCollegeId() || selectedCollegeId || '')
      if (!collegeId || (getUserCollegeId() && profile.collegeId && String(profile.collegeId) !== String(getUserCollegeId()))) return
      const branding = readCollegeBranding(collegeId, profile.collegeName || collegeName)
      if (branding.logoDataUrl) {
        if (active) setFacultyBrandLogo(branding.logoDataUrl)
        return
      }
      const collegeRecord = unwrapCollegeRecord(await getCollegeById(collegeId))
      const logoUrl = getCollegeLogoUrl(collegeId, collegeLogoValue(collegeRecord) || collegeLogoValue(profile), [collegeRecord?.code, collegeRecord?.collegeCode, collegeRecord?.name, collegeRecord?.collegeName, profile.collegeCode, profile.collegeName])
      if (!logoUrl) return
      const src = isBackendCollegeLogo(logoUrl) ? URL.createObjectURL(await fetchCollegeLogo(logoUrl)) : logoUrl
      if (isBackendCollegeLogo(logoUrl)) objectUrl = src
      if (active) setFacultyBrandLogo(src)
    }).catch(() => {})
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [normalizedRole, selectedCollegeId, collegeName])
  const collegeInitial = collegeName.trim().charAt(0).toUpperCase() || 'C'
  const [customBranding, setCustomBranding] = useState(() => readCollegeBranding(selectedCollegeId, collegeName))

  useEffect(() => {
    setCustomBranding(readCollegeBranding(selectedCollegeId, collegeName))
    const refresh = () => setCustomBranding(readCollegeBranding(selectedCollegeId, collegeName))
    window.addEventListener(COLLEGE_BRANDING_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(COLLEGE_BRANDING_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [selectedCollegeId, collegeName])


  useEffect(() => {
    setCollegeBrandLogo('')
    if (!showCollegeBrand || !selectedCollegeId || !collegeLogoUrl) return undefined
    let active = true
    let objectUrl = ''
    if (!isBackendCollegeLogo(collegeLogoUrl)) {
      setCollegeBrandLogo(collegeLogoUrl)
      return undefined
    }
    fetchCollegeLogo(collegeLogoUrl)
      .then(blob => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setCollegeBrandLogo(objectUrl)
      })
      .catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [showCollegeBrand, selectedCollegeId, collegeLogoUrl])
  const groups = useMemo(() => {
    if (platformMode) return [{ id: 'platform', label: 'Platform', items: PLATFORM_SIDEBAR_ENTRIES }]
    const modules = userRole === 'admin' ? MODULE_REGISTRY.map(entry => entry.id === 'academic_settings' ? { ...entry, navigation: true, label: 'Global Settings' } : entry) : MODULE_REGISTRY
    const source = status === 'error' || status === 'loading' ? unavailableNavigationGroups(userRole, modules) : navigationGroups({ role: userRole, access, selectedCollegeId, modules })
    return userRole === 'admin' ? groupAdminWorkspaces(source) : source
  }, [platformMode, status, userRole, access, selectedCollegeId])
  const activeId = useMemo(() => {
    if (platformMode) return activeSidebarEntry(pathname, userRole, PLATFORM_SIDEBAR_ENTRIES)
    const module = activeSidebarEntry(pathname, userRole) || (pathname === '/settings' || pathname.startsWith('/settings/') || pathname === '/global-settings' ? 'academic_settings' : null)
    const workspace = userRole === 'admin' && adminWorkspaceForModule(module)
    return workspace ? `workspace_${workspace.id}` : module
  }, [pathname, userRole, platformMode])


  useEffect(() => {
    const navigation = navigationRef.current
    if (!navigation) return
    navigation.scrollTop = Number(sessionStorage.getItem('pirnav-sidebar-scroll') || 0)
  }, [])

  const rememberScrollPosition = (event) => {
    sessionStorage.setItem('pirnav-sidebar-scroll', String(event.currentTarget.scrollTop))
  }

  return <>
    <button className={`sidebar-scrim ${open ? 'is-visible' : ''}`} onClick={onClose} aria-label="Close navigation" tabIndex={open ? 0 : -1} />
    <aside id="primary-navigation" className={`sidebar sidebar--module-icons ${platformMode ? 'sidebar--platform' : ''} ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label="Primary navigation">
      <div className="sidebar-brand">
        <span
          className="sidebar-brand__mark"
          aria-hidden="true"
          style={showCollegeBrand && customBranding.logoSize ? { width: `${customBranding.logoSize}px`, height: `${customBranding.logoSize}px` } : undefined}
        >
          {showCollegeBrand || normalizedRole === 'faculty'
            ? (normalizedRole === 'faculty' ? facultyBrandLogo : customBranding.logoDataUrl || collegeBrandLogo)
              ? <img src={normalizedRole === 'faculty' ? facultyBrandLogo : customBranding.logoDataUrl || collegeBrandLogo} alt="" onError={() => normalizedRole === 'faculty' ? setFacultyBrandLogo('') : setCollegeBrandLogo('')} />
              : <b className="sidebar-brand__initial">{collegeInitial}</b>
            : <PlatformBrandMark platformMode={platformMode} />}
        </span>
        <div className="sidebar-brand__copy">
          <strong
            title={showCollegeBrand ? (customBranding.firstLineText || collegeName) : 'Pirnav Group of Institutions'}
            style={showCollegeBrand ? { color: customBranding.firstLineColor, fontSize: `${customBranding.firstLineSize}px`, fontWeight: customBranding.firstLineWeight, textAlign: customBranding.firstLineAlign } : undefined}
          >
            {showCollegeBrand ? (customBranding.firstLineText || collegeName) : 'Pirnav'}
          </strong>
          {(showCollegeBrand ? customBranding.secondLineText : true) && (
            <span
              style={showCollegeBrand ? { color: customBranding.secondLineColor, fontSize: `${customBranding.secondLineSize}px`, fontWeight: customBranding.secondLineWeight, textAlign: customBranding.secondLineAlign } : undefined}
            >
              {showCollegeBrand ? customBranding.secondLineText : t('Group of Institutions')}
            </span>
          )}
          {showCollegeBrand && customBranding.taglineText && (
            <span
              style={{
                color: customBranding.taglineColor,
                fontSize: `${customBranding.taglineSize}px`,
                fontWeight: customBranding.taglineWeight,
                textAlign: customBranding.taglineAlign,
                display: 'block',
                lineHeight: 1.2,
              }}
            >
              {customBranding.taglineText}
            </span>
          )}
        </div>
        <button className="sidebar-collapse" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} title={collapsed ? 'Expand navigation' : 'Collapse navigation'}>{collapsed ? <FiChevronRight /> : <FiChevronLeft />}</button>
        <button className="sidebar-close" onClick={onClose} aria-label="Close navigation"><FiX /></button>
      </div>
      <nav ref={navigationRef} onScroll={rememberScrollPosition} className="sidebar-navigation">
        {status === 'loading' && <p className="sidebar-access-state" role="status">{t('Loading navigation…')}</p>}
        {status === 'signed-out' && <p className="sidebar-access-state" role="status">{t('Sign in to load navigation.')}</p>}
        {status === 'ready' && !platformMode && !selectedCollegeId && <p className="sidebar-access-state" role="status">{t('Select a college for college-specific records.')}</p>}
        {status === 'ready' && !groups.length && <p className="sidebar-access-state" role="status">{t('No navigation modules are available for your current access.')}</p>}
        <SidebarNavigation groups={groups.map(group => ({ ...group, label: t(group.label), items: group.items.map(entry => ({ ...entry, label: t(entry.label), children: entry.children?.map(child => ({ ...child, label: t(child.label) })) })) }))} activeId={activeId} pathname={pathname} collapsed={collapsed} onToggleCollapse={onToggleCollapse} onNavigate={onClose} />
      </nav>
    </aside>
  </>
}
