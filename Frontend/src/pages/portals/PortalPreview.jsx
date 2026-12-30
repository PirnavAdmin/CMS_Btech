import { Navigate, useNavigate } from 'react-router-dom'
import { portalPreviewEnabled, signInPortalPreview } from '../../auth/portalPreview.js'
import '../../styles/portals.css'

export default function PortalPreview() {
  const navigate = useNavigate()
  const previews = [
    { role: 'admin', label: 'Preview admin', path: '/user-access' },
    { role: 'faculty', label: 'Preview faculty', path: '/faculty-portal/dashboard' },
    { role: 'student', label: 'Preview student', path: '/student-portal/dashboard' },
    { role: 'staff', label: 'Preview staff portal · Exam Management', path: '/staff-portal/exam-management' },
    { role: 'accountant', label: 'Preview staff finance', path: '/staff-portal/dashboard' },
    { role: 'hod', label: 'Preview HOD workspace', path: '/staff-portal/dashboard' },
    { role: 'laboratory', label: 'Preview laboratory operations', path: '/staff-portal/dashboard' },
    { role: 'placement', label: 'Preview placement workspace', path: '/staff-portal/dashboard' },
  ]
  if (!portalPreviewEnabled) return <Navigate to="/login" replace />
  return <main className="portal-preview"><section className="portal-card portal-page"><p className="portal-eyebrow">Development only</p><h1>Explore the portals</h1><p>Use a sample identity to review the frontend. This preview creates no real accounts and uses no backend authentication. Examination and staff finance screens use sample records; finance actions that write to the college database stay disabled.</p><div className="portal-actions">{previews.map(({ role, label, path }) => <button className="primary" key={role} onClick={() => { signInPortalPreview(role); navigate(path, { replace: true }) }}>{label}</button>)}</div></section></main>
}
