import ModuleIcon from '../../config/ModuleIcon.jsx'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import { facultySidebarIcons } from './portalNavigation.js'

export default function FacultySidebarIcon({ moduleKey }) {
  const config = facultySidebarIcons[moduleKey] || { type: 'icon', icon: 'circle-help', color: '#66758a' }

  return <span className="faculty-sidebar-icon" aria-hidden="true">
    {config.type === 'illustration'
      ? <NavigationIcon moduleId={config.moduleId} />
      : <ModuleIcon className="faculty-sidebar-icon-svg" icon={config.icon} style={{ color: config.color }} />}
  </span>
}
