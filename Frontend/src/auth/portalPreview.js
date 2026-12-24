import { signIn, getAuthStorage, getUserRole } from './auth.js'

export const portalPreviewEnabled = import.meta.env.DEV && import.meta.env.VITE_PORTAL_PREVIEW === 'true'
// When local examination preview is enabled, any signed-in staff account can
// open the examination workspace directly. The storage marker remains useful
// for the dedicated preview sign-in flow, while the staff role fallback avoids
// sending developers back through that flow just to inspect an examination URL.
export const isPortalPreview = () => portalPreviewEnabled && (
  getAuthStorage()?.getItem('cms-portal-preview') === 'true' || getUserRole() === 'staff'
)

export function signInPortalPreview(role) {
  if (!portalPreviewEnabled) throw new Error('Portal preview is only available when explicitly enabled in development.')
  const users = {
    admin: ['admin-1', 'Dr. Rajesh Kumar'],
    faculty: ['faculty-1', 'Dr. Ananya Rao'],
    student: ['student-1', 'Aarav Reddy'],
    staff: ['staff-preview', 'Staff Preview'],
  }
  if (!users[role]) throw new Error('Choose a valid preview role.')
  const [id, name] = users[role]
  signIn(role, '', '', false, { id, name, collegeId: 'preview-college', ...(role === 'staff' ? { designation: 'Staff Preview' } : {}) })
  getAuthStorage().setItem('cms-portal-preview', 'true')
}
