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
    accountant: ['accountant-preview', 'Manisha Rao'],
    hod: ['hod-preview', 'Dr. Ananya Rao'],
    laboratory: ['lab-preview', 'Sirisha K.'],
    placement: ['placement-preview', 'Bhavana Reddy'],
  }
  if (!users[role]) throw new Error('Choose a valid preview role.')
  const [id, name] = users[role]
  const authRole = role === 'accountant' ? 'staff' : role
  const designation = role === 'accountant' ? 'Accountant' : role === 'hod' ? 'Head of Department' : role === 'laboratory' ? 'Lab Assistant' : role === 'placement' ? 'Training & Placement Coordinator' : role === 'staff' ? 'Staff Preview' : undefined
  signIn(authRole, '', '', false, { id, name, collegeId: 'preview-college', ...(designation ? { designation, assignedRole: designation } : {}) })
  const storage = getAuthStorage()
  storage.setItem('cms-portal-preview', 'true')
  // Cached permissions from the previously signed-in account must not narrow
  // the navigation shown for a sample preview identity.
  storage.removeItem('btech-user-permissions')
  if (role === 'hod' || role === 'laboratory' || role === 'placement') {
    storage.setItem('btech-user-department-id', role === 'hod' ? '1' : '2')
    storage.setItem('btech-user-department', role === 'hod' ? 'Computer Science' : role === 'laboratory' ? 'Chemistry Lab' : 'Training & Placement')
  }
}
