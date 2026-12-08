import { useState } from 'react'
import { FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiFileText, FiHelpCircle, FiInfo, FiMail, FiMonitor, FiMoon, FiSettings, FiSun, FiUser, FiZap } from 'react-icons/fi'
import { useTheme } from '../../hooks/useTheme'
import ThemeColorPicker from '../../components/ThemeColorPicker.jsx'
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext.jsx'
import './student-settings.css'

const DISPLAY_KEY = 'pirnav-student-display-preferences'
const notificationItems = [
  ['Email notifications', FiMail], ['Portal notifications', FiBell], ['Examination reminders', FiCalendar],
  ['Assignment reminders', FiFileText], ['Announcement alerts', FiZap], ['Attendance alerts', FiCheckCircle],
  ['Fee due reminders', FiInfo], ['Library due date reminders', FiBookOpen], ['Message notifications', FiHelpCircle],
]
const readDisplay = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(DISPLAY_KEY) || '{}')
    return { itemsPerPage: ['10', '20', '50', '100'].includes(String(saved.itemsPerPage)) ? String(saved.itemsPerPage) : '10', dateFormat: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(saved.dateFormat) ? saved.dateFormat : 'DD/MM/YYYY', compact: saved.compact === true }
  } catch { return { itemsPerPage: '10', dateFormat: 'DD/MM/YYYY', compact: false } }
}
function SettingsCard({ icon: Icon, title, children, className = '' }) {
  return <section className={`ss-card ${className}`}><header><span><Icon aria-hidden="true" /></span><h2>{title}</h2></header>{children}</section>
}
function SettingRow({ icon: Icon, label, description, children }) {
  return <div className="ss-row"><span className="ss-row-icon"><Icon aria-hidden="true" /></span><span className="ss-row-copy"><strong>{label}</strong>{description && <small>{description}</small>}</span>{children}</div>
}
function Unavailable({ children = 'Unavailable', t }) { return <span className="ss-unavailable" title={t(children)}>{t(children)}</span> }

export default function StudentSettings() {
  const { language, setLanguage, t } = useLanguage()
  const theme = useTheme()
  const [displaySettings, setDisplaySettings] = useState(readDisplay)
  const [saved, setSaved] = useState(false)
  const updateDisplay = (patch) => {
    const next = { ...displaySettings, ...patch }
    setDisplaySettings(next); setSaved(false)
    try { localStorage.setItem(DISPLAY_KEY, JSON.stringify(next)); setSaved(true) } catch { setSaved(false) }
  }
  return <main className={`portal-page ss-page${displaySettings.compact ? ' ss-compact' : ''}`}>
    <header className="ss-heading"><span><FiSettings aria-hidden="true" /></span><div><h1>{t('Settings')}</h1><p>{t('Manage your account preferences and portal settings.')}</p></div>{saved && <span className="ss-saved" role="status"><FiCheckCircle /> {t('Saved on this device')}</span>}</header>

    <div className="ss-grid">
      <SettingsCard icon={FiUser} title={t('Account Preferences')}>
        <SettingRow icon={FiMonitor} label={t('Language')} description={t('Choose the language for the application interface.')}><select value={language} onChange={event => setLanguage(event.target.value)} aria-label={t('Language')}>{LANGUAGE_OPTIONS.map(option => <option key={option.code} value={option.code}>{option.nativeName}</option>)}</select></SettingRow>
        <SettingRow icon={theme.effectiveTheme === 'dark' ? FiMoon : FiSun} label={t('Theme')} description={t('Applied across the portal')}><select value={theme.appearance} onChange={event => theme.setAppearance(event.target.value)} aria-label={t('Theme')}><option value="light">{t('Light Mode')}</option><option value="dark">{t('Dark Mode')}</option><option value="system">{t('System Default')}</option></select></SettingRow>
        <SettingRow icon={FiZap} label={t('Theme color')} description={t('Choose an accent color for the student portal')}><ThemeColorPicker className="ss-theme-trigger" heading={t('Student Portal theme')} ariaLabel={t('Open student theme settings')} /></SettingRow>
        <div className="ss-card-note">{t('Language changes are saved on this device and applied throughout the interface.')}</div>
      </SettingsCard>

      <SettingsCard icon={FiMonitor} title={t('Display Settings')}>
        <SettingRow icon={FiFileText} label={t('Items per page')} description={t('Saved locally in this browser')}><select value={displaySettings.itemsPerPage} onChange={event => updateDisplay({ itemsPerPage: event.target.value })} aria-label={t('Items per page')}>{['10', '20', '50', '100'].map(value => <option key={value}>{value}</option>)}</select></SettingRow>
        <SettingRow icon={FiCalendar} label={t('Date format')} description={t('Saved locally in this browser')}><select value={displaySettings.dateFormat} onChange={event => updateDisplay({ dateFormat: event.target.value })} aria-label={t('Date format')}><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></SettingRow>
        <SettingRow icon={FiZap} label={t('Compact view')} description={t('Tighten spacing on this Settings page')}><label className="ss-switch"><input type="checkbox" checked={displaySettings.compact} onChange={event => updateDisplay({ compact: event.target.checked })} aria-label={t('Compact view')} /><span /></label></SettingRow>
        <div className="ss-card-note">{t('These display choices are stored in this browser. Other portal modules do not currently read them.')}</div>
      </SettingsCard>

      <SettingsCard icon={FiBell} title={t('Notification Settings')} className="ss-notification-card">
        <div className="ss-notification-list">{notificationItems.map(([label, Icon]) => <SettingRow key={label} icon={Icon} label={t(label)}><Unavailable t={t}>Not configured</Unavailable></SettingRow>)}</div>
        <div className="ss-card-note">{t('The current student portal has no notification preference service. No notification settings have been changed.')}</div>
      </SettingsCard>

    </div>
  </main>
}
