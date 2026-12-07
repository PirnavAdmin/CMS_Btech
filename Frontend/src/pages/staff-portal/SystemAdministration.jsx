import { Link } from 'react-router-dom'
import { FiActivity, FiArrowUpRight, FiBriefcase, FiDatabase, FiLock, FiSettings, FiShield, FiUsers } from 'react-icons/fi'
import './system-administration.css'

const areas = [
  { title: 'User Management', text: 'Open the existing user directory to search accounts and review user access. Actions remain governed by its current permissions.', icon: FiUsers, links: [{ label: 'Open user directory', to: '/user-access' }] },
  { title: 'Roles & Permissions', text: 'Review role assignments and account access through the secured user access workspace.', icon: FiShield, links: [{ label: 'Review access', to: '/user-access' }] },
  { title: 'Department Management', text: 'View and manage departments using the existing academic structure module.', icon: FiBriefcase, links: [{ label: 'Open departments', to: '/department-management' }] },
  { title: 'System Configuration', text: 'General and portal configuration are available in the existing Settings module.', icon: FiSettings, links: [{ label: 'Open settings', to: '/settings' }] },
  { title: 'Security & Audit', text: 'Account activity details are available where exposed by the secured user access module. A portal-wide audit feed is not connected here.', icon: FiLock, links: [{ label: 'Review account activity', to: '/user-access' }] },
  { title: 'Backup & Maintenance', text: 'Backup status and system health are not exposed to this staff workspace. No status is inferred or simulated.', icon: FiDatabase, links: [] },
]

export default function SystemAdministration({ identity }) {
  return <main className="sp-page sa-admin-page">
    <header className="sp-heading">
      <div><p className="sp-eyebrow">SYSTEM ADMINISTRATION / {identity.department || 'STAFF WORKSPACE'}</p><h1>System Management</h1><p>Administration tools connected to the existing secured modules.</p></div>
      <span className="sa-admin-role"><FiShield aria-hidden="true" /> {identity.designation || 'System Administrator'}</span>
    </header>
    <section className="sa-admin-note" role="status"><FiActivity aria-hidden="true" /><span>Each linked module applies its existing authentication and permission checks. This workspace does not perform unsupported system changes.</span></section>
    <section className="sa-admin-grid" aria-label="System administration sections">
      {areas.map(({ title, text, icon: Icon, links }) => <article className="sa-admin-card" key={title}>
        <div className="sa-admin-card__icon"><Icon aria-hidden="true" /></div><div className="sa-admin-card__body"><h2>{title}</h2><p>{text}</p>
          {links.length ? <div className="sa-admin-card__links">{links.map(link => <Link key={link.to + link.label} to={link.to}>{link.label}<FiArrowUpRight aria-hidden="true" /></Link>)}</div> : <span className="sa-admin-unavailable">Status unavailable</span>}
        </div>
      </article>)}
    </section>
  </main>
}
