import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PlatformLogo from './PlatformLogo.jsx'
import { useLocation, useNavigate } from 'react-router-dom'
import { FiChevronLeft, FiChevronRight, FiSliders, FiX } from 'react-icons/fi'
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
import { useOptionalAcademic } from '../context/AcademicContext.jsx'
import { COLLEGE_BRANDING_EVENT, readCollegeBranding } from '../utils/collegeBranding'
import './Sidebar.css'

function PlatformBrandMark({ platformMode }) {
  const fallback = <svg viewBox="0 0 36 36" focusable="false">
    <path d="M10 29V8h9.1c6.1 0 9.4 3.1 9.4 8s-3.3 8-9.4 8H15v5h-5Zm5-9h4c3.1 0 4.6-1.3 4.6-4s-1.5-4-4.6-4h-4v8Z" fill="currentColor" />
    <circle cx="27.5" cy="27.5" r="2.5" fill="currentColor" />
  </svg>
  return platformMode ? <PlatformLogo fallback={fallback} /> : fallback
}

export default function Sidebar({ open = false, onClose = () => {}, collapsed = false, onToggleCollapse = () => {}, menuOverride = null }) {
  const { t } = useLanguage()
  const userRole = getUserRole()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const navigationRef = useRef(null)
  // Use academic context when the host layout provides it, while remaining
  // safe for standalone portals that intentionally omit AcademicProvider.
  const academic = useOptionalAcademic()
  const selectedCollegeId = academic?.selectedCollegeId || getUserCollegeId() || null
  const selectedCollege = academic?.selectedCollege || null
  const collegeLoading = academic?.loading ?? false
  const collegeAccess = academic?.collegeAccess || null
  const [collegeBrandLogo, setCollegeBrandLogo] = useState('')
  const [brandPopupOpen, setBrandPopupOpen] = useState(false)
  const [facultyBrandLogo, setFacultyBrandLogo] = useState('')
  const { status, access } = useSidebarAccess({ token: getAccessToken(), collegeId: selectedCollegeId, collegeLoading, providedAccess: collegeAccess })
  const platformMode = userRole === ROLES.SUPER_ADMIN && status === 'ready' && access?.isSuperAdmin === true
  const normalizedRole = String(userRole || '').toLowerCase().replace(/[\s-]+/g, '_')
  const isFacultyRole = normalizedRole.includes('faculty')
  const showCollegeBrand = status === 'ready' && ['admin', 'college_admin', 'collegeadmin'].includes(normalizedRole) && access?.isSuperAdmin !== true
  const collegeName = selectedCollege?.collegeName || selectedCollege?.name || selectedCollege?.CollegeName || 'College'
  const collegeCode = selectedCollege?.collegeCode || selectedCollege?.code || selectedCollege?.CollegeCode || ''
  const collegeLogoUrl = getCollegeLogoUrl(selectedCollegeId, collegeLogoValue(selectedCollege), [collegeCode, collegeName])
  useEffect(() => {
    if (!isFacultyRole) return undefined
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
  }, [isFacultyRole, selectedCollegeId, collegeName])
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
    if (Array.isArray(menuOverride) && menuOverride.length > 0) {
      return menuOverride.map((section, sectionIndex) => ({
        id: `override-${sectionIndex}-${section.section || 'section'}`,
        label: section.section || '',
        order: sectionIndex,
        items: (section.items || []).map((item, itemIndex) => ({
          ...item,
          id: item.id || `override-item-${sectionIndex}-${itemIndex}`,
          path: item.path || item.to,
          children: Array.isArray(item.children) ? item.children : [],
          navigation: true,
          roles: [userRole],
        })),
      }))
    }
    if (pathname.startsWith('/canteen-manager')) {
      const base = '/canteen-manager'
      return [{
        id: 'canteen-manager',
        label: 'Campus Canteen',
        order: 10,
        items: [{
          id: 'canteen_management',
          label: 'Canteen Management',
          path: base,
          section: 'campus',
          navigation: true,
          roles: [userRole],
          children: [
            ['Dashboard', ''], ['Menu Management', '/menu'], ['Order Management', '/orders'],
            ['Inventory Management', '/inventory'], ['Outlet Management', '/outlets'],
            ['Category Management', '/categories'], ['Reports', '/reports'],
            ['Feedback', '/feedback'], ['Wallets', '/wallets'], ['Settings', '/settings'],
          ].map(([label, suffix], index) => ({ id: `canteen-manager-${index}`, label, path: `${base}${suffix}` }))
        }]
      }]
    }
    if (platformMode) return [{ id: 'platform', label: 'Platform', items: PLATFORM_SIDEBAR_ENTRIES }]
    const modules = userRole === 'admin' ? MODULE_REGISTRY.map(entry => entry.id === 'academic_settings' ? { ...entry, navigation: true, label: 'Global Settings' } : entry) : MODULE_REGISTRY
    const source = status === 'error' || status === 'loading' ? unavailableNavigationGroups(userRole, modules) : navigationGroups({ role: userRole, access, selectedCollegeId, modules })
    const normalizedSidebarRole = String(userRole || '').toLowerCase().replace(/[\s-]+/g, '_')
    const isCollegeAdmin = ['admin', 'college_admin', 'collegeadmin'].includes(normalizedSidebarRole)
    if (!isCollegeAdmin) return source
    const hasCanteen = source.some(section => section.items?.some(item => item.id === 'canteen_management'))
    const canteen = modules.find(item => item.id === 'canteen_management')
    const adminSource = !hasCanteen && canteen
      ? [...source, { id: 'canteen', label: 'Campus Services', order: 80, items: [{ ...canteen, roles: [userRole] }] }]
      : source
    return groupAdminWorkspaces(adminSource)
  }, [menuOverride, pathname, platformMode, status, userRole, access, selectedCollegeId])
  const activeId = useMemo(() => {
    if (Array.isArray(menuOverride) && menuOverride.length > 0) {
      const normalizedPath = pathname.replace(/\/+$/, '') || '/'
      return menuOverride.flatMap(section => section.items || []).find(item => {
        const itemPath = String(item.path || item.to || '').split('?')[0].replace(/\/+$/, '') || '/'
        return normalizedPath === itemPath || (itemPath !== '/' && normalizedPath.startsWith(`${itemPath}/`))
      })?.id || null
    }
    if (platformMode) return activeSidebarEntry(pathname, userRole, PLATFORM_SIDEBAR_ENTRIES)
    const module = activeSidebarEntry(pathname, userRole) || (pathname === '/settings' || pathname.startsWith('/settings/') || pathname === '/global-settings' ? 'academic_settings' : null)
    const workspace = userRole === 'admin' && adminWorkspaceForModule(module)
    return workspace ? `workspace_${workspace.id}` : module
  }, [pathname, userRole, platformMode])


  useEffect(() => {
    if (!brandPopupOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setBrandPopupOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [brandPopupOpen])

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
        <button
          type="button"
          className="sidebar-brand__trigger"
          onClick={() => setBrandPopupOpen(true)}
          aria-label="View institution details and branding"
          title="Click to view full details & branding"
        >
          <span
            className="sidebar-brand__mark"
            aria-hidden="true"
            style={showCollegeBrand && customBranding.logoSize ? { width: `${customBranding.logoSize}px`, height: `${customBranding.logoSize}px` } : undefined}
          >
            {showCollegeBrand || isFacultyRole
              ? (isFacultyRole ? facultyBrandLogo : customBranding.logoDataUrl || collegeBrandLogo)
                ? <img src={isFacultyRole ? facultyBrandLogo : customBranding.logoDataUrl || collegeBrandLogo} alt="" onError={() => isFacultyRole ? setFacultyBrandLogo('') : setCollegeBrandLogo('')} />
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
        </button>
        <button className="sidebar-collapse" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} title={collapsed ? 'Expand navigation' : 'Collapse navigation'}>{collapsed ? <FiChevronRight /> : <FiChevronLeft />}</button>
        <button className="sidebar-close" onClick={onClose} aria-label="Close navigation"><FiX /></button>
      </div>
      <nav ref={navigationRef} onScroll={rememberScrollPosition} className="sidebar-navigation">
        {status === 'loading' && <p className="sidebar-access-state" role="status">{t('Loading navigation…')}</p>}
        {status === 'signed-out' && <p className="sidebar-access-state" role="status">{t('Sign in to load navigation.')}</p>}
        {status === 'ready' && !platformMode && !selectedCollegeId && <p className="sidebar-access-state" role="status">{t('Select a college for college-specific records.')}</p>}
        {status === 'ready' && !groups.length && <p className="sidebar-access-state" role="status">{t('No navigation modules are available for your current access.')}</p>}
        <SidebarNavigation groups={groups.map(group => ({ ...group, label: t(group.label), items: group.items.map(entry => ({ ...entry, label: t(entry.label), children: entry.children?.map(child => ({ ...child, label: t(child.label) })) })) }))} activeId={activeId} pathname={`${pathname}${search}`} collapsed={collapsed} onToggleCollapse={onToggleCollapse} onNavigate={onClose} />
      </nav>
    </aside>
    {brandPopupOpen && typeof document !== 'undefined' && createPortal(
      <div className="sidebar-brand-modal__backdrop" onClick={() => setBrandPopupOpen(false)}>
        <section
          className="sidebar-brand-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Institution Branding Details"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="sidebar-brand-modal__close"
            onClick={() => setBrandPopupOpen(false)}
            aria-label="Close popup"
          >
            <FiX />
          </button>
          <div className="sidebar-brand-modal__hero">
            <span className="sidebar-brand-modal__logo">
              {showCollegeBrand
                ? (customBranding.logoDataUrl || collegeBrandLogo)
                  ? <img src={customBranding.logoDataUrl || collegeBrandLogo} alt="" />
                  : <b>{collegeInitial}</b>
                : <PlatformBrandMark platformMode={platformMode} />}
            </span>
            <div className="sidebar-brand-modal__text">
              <h2>{showCollegeBrand ? (customBranding.firstLineText || collegeName) : 'Pirnav Group of Institutions'}</h2>
              {showCollegeBrand && customBranding.secondLineText && <p className="is-subtitle">{customBranding.secondLineText}</p>}
              {!showCollegeBrand && <p className="is-subtitle">{t('Group of Institutions')}</p>}
              {showCollegeBrand && customBranding.taglineText && <p className="is-tagline">{customBranding.taglineText}</p>}
              {showCollegeBrand && collegeCode && <span className="sidebar-brand-modal__code">Code: {collegeCode}</span>}
            </div>
          </div>
          <div className="sidebar-brand-modal__actions">
            {showCollegeBrand ? (
              <>
                <button
                  type="button"
                  className="erp-btn erp-btn--secondary"
                  onClick={() => {
                    setBrandPopupOpen(false)
                    onClose()
                    navigate('/college-profile')
                  }}
                >
                  College Profile
                </button>
                <button
                  type="button"
                  className="erp-btn erp-btn--primary"
                  onClick={() => {
                    setBrandPopupOpen(false)
                    onClose()
                    navigate('/settings/branding')
                  }}
                >
                  <FiSliders aria-hidden="true" /> Customize Branding
                </button>
              </>
            ) : (
              <button
                type="button"
                className="erp-btn erp-btn--primary"
                onClick={() => {
                  setBrandPopupOpen(false)
                  onClose()
                  navigate('/superadmin/settings')
                }}
              >
                <FiSliders aria-hidden="true" /> Platform Settings
              </button>
            )}
          </div>
        </section>
      </div>,
      document.body
    )}
  </>
}
