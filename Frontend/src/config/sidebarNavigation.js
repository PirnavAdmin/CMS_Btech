import { MODULE_BY_ID, MODULE_REGISTRY } from './moduleRegistry.js'
import { NAVIGATION_SECTIONS } from './navigationSections.js'
import { hasModuleAction } from '../auth/collegeAuthorization.js'
import { ROLES } from '../auth/roles.js'

export const PLATFORM_WORKSPACE_ENTRIES = [
  'colleges', 'demo_requests', 'subscriptions', 'accounts_billing', 'roles_permissions', 'platform_settings',
].map(id => ({ ...MODULE_BY_ID[id], roles: [ROLES.SUPER_ADMIN] }))

export const PLATFORM_SIDEBAR_ENTRIES = [
  { ...MODULE_BY_ID.dashboard, label: 'Dashboard', path: '/superadmin/dashboard', roles: [ROLES.SUPER_ADMIN] },
  ...PLATFORM_WORKSPACE_ENTRIES,
]

const cleanPath = pathname => typeof pathname === 'string' ? (pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/') : ''
const matches = (pathname, prefix) => typeof prefix === 'string' && (pathname === prefix || (prefix !== '/' && pathname.startsWith(prefix + '/')))
const ordered = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id)

// Flatten only explicit sidebar entries; route-only/system registry rows stay out.
export function sidebarEntries(modules = MODULE_REGISTRY) {
  return modules.flatMap(module => [
    ...(module.navigation ? [{ ...module, roles: module.sidebarRoles || module.roles }] : []),
    ...(module.sidebarVariants || []).map(variant => ({ ...module, ...variant, moduleId: module.id, navigation: true })),
  ])
}

// Sidebar visibility only. Existing route guards and backend checks remain authoritative.
export function canDisplaySidebarEntry(entry, access, role, features) {
  // Campus Canteen is an admin workspace protected by the route guard. Keep
  // its navigation visible even when older access payloads do not yet include
  // a dedicated canteen permission key.
  if (entry.id === 'canteen_management' && ['admin', 'college_admin', 'collegeadmin'].includes(String(role || '').toLowerCase().replace(/[\s-]+/g, '_'))) return true
  if (!entry.roles?.includes(role) || !entry.permission?.module || entry.permission.action !== 'view') return false
  if (!access || typeof access !== 'object') return false
  const featureKey = entry.availability?.featureKey
  if (featureKey && features?.[featureKey] !== true) return false
  if (entry.availability?.status === 'unavailable') return false
  return hasModuleAction(access, entry.permission.module, 'view')
}

export function navigationGroups({ role, access, selectedCollegeId, features, modules = MODULE_REGISTRY, sections = NAVIGATION_SECTIONS }) {
  if (!access || (selectedCollegeId && Object.hasOwn(access, 'collegeId') && String(access.collegeId) !== String(selectedCollegeId))) return []
  const seen = new Set()
  const visible = sidebarEntries(modules).filter(entry => canDisplaySidebarEntry(entry, access, role, features)).sort(ordered)
    .filter(entry => {
      if (seen.has(entry.id) || seen.has(entry.path)) return false
      seen.add(entry.id); seen.add(entry.path); return true
    }).map(entry => ({ ...entry, children: (entry.children || []).filter(child => canDisplaySidebarEntry({
      ...entry, ...child,
      permission: Object.hasOwn(child, 'permission') ? child.permission : entry.permission,
    }, access, role, features)).sort(ordered) }))
  return [...sections].sort(ordered).map(section => ({ ...section, items: visible.filter(entry => entry.section === section.id) })).filter(section => section.items.length)
}

// A navigation shell for an unavailable service. These links never grant access
// to page content; route boundaries still require current server permissions.
export function unavailableNavigationGroups(role, modules = MODULE_REGISTRY, sections = NAVIGATION_SECTIONS) {
  const eligible = entry => entry.roles?.includes(role) && entry.permission?.action === 'view'
    && entry.permission.module !== 'inventory_management'
    && entry.availability?.status !== 'unavailable' && !entry.availability?.featureKey
  const seen = new Set()
  const items = sidebarEntries(modules).filter(eligible).sort(ordered).filter(entry => {
    if (seen.has(entry.path)) return false
    seen.add(entry.path)
    return true
  }).map(entry => ({ ...entry, children: (entry.children || []).filter(child => eligible({ ...entry, ...child })).sort(ordered) }))
  return [...sections].sort(ordered).map(section => ({ ...section, items: items.filter(entry => entry.section === section.id) })).filter(section => section.items.length)
}

// Compare all role-eligible entries, including denied ones, to avoid selecting a
// broad parent such as Faculty Directory for an attendance route it does not own.
export function activeSidebarEntry(pathname, role, entries = sidebarEntries()) {
  const path = cleanPath(pathname)
  return entries.filter(entry => entry.roles?.includes(role) && !(entry.activeExcludes || []).some(prefix => matches(path, prefix)))
    .flatMap(entry => [entry.path, ...(entry.aliases || []), ...(entry.children || []).flatMap(child => [child.path, ...(child.aliases || [])])]
      .filter(prefix => matches(path, prefix)).map(prefix => ({ entry, length: prefix.length })))
    .sort((a, b) => b.length - a.length || ordered(a.entry, b.entry))[0]?.entry.id || null
}

export function activeSidebarChild(entry, pathname) {
  const path = cleanPath(pathname)
  const raw = typeof pathname === 'string' ? pathname.split('#')[0] : ''
  const queryIndex = raw.indexOf('?')
  const query = queryIndex >= 0 ? raw.slice(queryIndex) : ''
  const category = query ? new URLSearchParams(query).get('category') : null
  return (entry.children || []).flatMap(child => [child.path, ...(child.aliases || [])]
    .flatMap(prefix => {
      const prefixPath = cleanPath(prefix)
      const prefixQueryIndex = typeof prefix === 'string' ? prefix.indexOf('?') : -1
      const prefixQuery = prefixQueryIndex >= 0 ? prefix.slice(prefixQueryIndex) : ''
      const prefixCategory = prefixQuery ? new URLSearchParams(prefixQuery).get('category') : null
      if (prefixCategory) {
        return category && prefixCategory === category && matches(path, prefixPath)
          ? [{ child, length: prefixPath.length + prefixQuery.length + 1000 }]
          : []
      }
      return matches(path, prefixPath) ? [{ child, length: prefixPath.length }] : []
    }))
    .sort((a, b) => b.length - a.length)[0]?.child.id || null
}
