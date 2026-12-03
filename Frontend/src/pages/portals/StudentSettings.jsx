import { useCallback, useEffect, useState } from 'react'
import { FiAlertCircle, FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiEye, FiFileText, FiHelpCircle, FiInfo, FiLock, FiMail, FiMonitor, FiMoon, FiPhone, FiSettings, FiShield, FiSun, FiUser, FiZap } from 'react-icons/fi'
import { profileApi } from '../../api/apiEndpoints'
import { useTheme } from '../../hooks/useTheme'
import FacultyChangePassword from '../../components/portals/FacultyChangePassword'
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
const formatLogin = value => {
  if (!value) return 'Not available'
  const raw = String(value).trim()
  const parsed = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`)
  return Number.isNaN(parsed.getTime()) ? 'Not available' : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(parsed)
}

function SettingsCard({ icon: Icon, title, children, className = '' }) {
  return <section className={`ss-card ${className}`}><header><span><Icon aria-hidden="true" /></span><h2>{title}</h2></header>{children}</section>
}
function SettingRow({ icon: Icon, label, description, children }) {
  return <div className="ss-row"><span className="ss-row-icon"><Icon aria-hidden="true" /></span><span className="ss-row-copy"><strong>{label}</strong>{description && <small>{description}</small>}</span>{children}</div>
}
function Unavailable({ children = 'Unavailable' }) { return <span className="ss-unavailable" title={children}>{children}</span> }

export default function StudentSettings() {
  const { language, setLanguage, t } = useLanguage()
  const theme = useTheme()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [displaySettings, setDisplaySettings] = useState(readDisplay)
  const [saved, setSaved] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const load = useCallback(async () => {
    setLoading(true); setLoadError('')
    try { setProfile(await profileApi.getProfile()) }
    catch (reason) { setProfile(null); setLoadError(reason.message || 'Unable to load account information.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const updateDisplay = (patch) => {
    const next = { ...displaySettings, ...patch }
    setDisplaySettings(next); setSaved(false)
    try { localStorage.setItem(DISPLAY_KEY, JSON.stringify(next)); setSaved(true) } catch { setSaved(false) }
  }
  const phone = profile?.collegePhone || profile?.collegeMobile
  const email = profile?.collegeEmail
  const status = profile?.status || 'Not available'

  return <main className={`portal-page ss-page${displaySettings.compact ? ' ss-compact' : ''}`}>
    <header className="ss-heading"><span><FiSettings aria-hidden="true" /></span><div><h1>{t('Settings')}</h1><p>{t('Manage your account preferences and portal settings.')}</p></div>{saved && <span className="ss-saved" role="status"><FiCheckCircle /> {t('Saved on this device')}</span>}</header>
    {loadError && <div className="ss-load-error" role="alert"><FiAlertCircle /><span>{loadError}</span><button type="button" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Retry'}</button></div>}

    <div className="ss-grid">
      <SettingsCard icon={FiUser} title={t('Account Preferences')}>
        <SettingRow icon={FiMonitor} label={t('Language')} description={t('Choose the language for the application interface.')}><select value={language} onChange={event => setLanguage(event.target.value)} aria-label={t('Language')}>{LANGUAGE_OPTIONS.map(option => <option key={option.code} value={option.code}>{option.nativeName}</option>)}</select></SettingRow>
        <SettingRow icon={theme.effectiveTheme === 'dark' ? FiMoon : FiSun} label="Theme" description="Applied across the portal"><select value={theme.appearance} onChange={event => theme.setAppearance(event.target.value)} aria-label="Theme"><option value="light">Light Mode</option><option value="dark">Dark Mode</option><option value="system">System Default</option></select></SettingRow>
        <div className="ss-card-note">{t('Language changes are saved on this device and applied throughout the interface.')}</div>
      </SettingsCard>

      <SettingsCard icon={FiBell} title="Notification Settings">
        <div className="ss-notification-list">{notificationItems.map(([label, Icon]) => <SettingRow key={label} icon={Icon} label={label}><Unavailable>Not configured</Unavailable></SettingRow>)}</div>
        <div className="ss-card-note">The current student portal has no notification preference service. No notification settings have been changed.</div>
      </SettingsCard>

      <SettingsCard icon={FiShield} title="Privacy & Security">
        <SettingRow icon={FiLock} label="Change password" description="Update your account password securely"><button type="button" className="ss-action" onClick={() => setPasswordOpen(true)}>Change password</button></SettingRow>
        <SettingRow icon={FiShield} label="Two-factor authentication" description="Manage additional sign-in verification"><Unavailable>Not supported</Unavailable></SettingRow>
        <SettingRow icon={FiEye} label="Login activity" description="Review recent account sign-ins"><Unavailable>Not available</Unavailable></SettingRow>
      </SettingsCard>

      <SettingsCard icon={FiMonitor} title="Display Settings">
        <SettingRow icon={FiFileText} label="Items per page" description="Saved locally in this browser"><select value={displaySettings.itemsPerPage} onChange={event => updateDisplay({ itemsPerPage: event.target.value })} aria-label="Items per page">{['10', '20', '50', '100'].map(value => <option key={value}>{value}</option>)}</select></SettingRow>
        <SettingRow icon={FiCalendar} label="Date format" description="Saved locally in this browser"><select value={displaySettings.dateFormat} onChange={event => updateDisplay({ dateFormat: event.target.value })} aria-label="Date format"><option>DD/MM/YYYY</option><option>MM/DD/YYYY</option><option>YYYY-MM-DD</option></select></SettingRow>
        <SettingRow icon={FiZap} label="Compact view" description="Tighten spacing on this Settings page"><label className="ss-switch"><input type="checkbox" checked={displaySettings.compact} onChange={event => updateDisplay({ compact: event.target.checked })} aria-label="Compact view" /><span /></label></SettingRow>
        <div className="ss-card-note">These display choices are stored in this browser. Other portal modules do not currently read them.</div>
      </SettingsCard>

      <SettingsCard icon={FiUser} title="Account Information" className="ss-account-card">
        {loading ? <div className="ss-inline-loading" role="status">Loading account details…</div> : loadError ? <div className="ss-inline-error">Account details are unavailable.</div> : <div className="ss-account-grid"><div><span>Student name</span><strong>{profile?.fullName || '—'}</strong></div><div><span>Registration number</span><strong>{profile?.registrationNumber || '—'}</strong></div><div><span>Student ID</span><strong>{profile?.studentId || '—'}</strong></div><div><span>Registered email</span><strong>{profile?.email || '—'}</strong></div><div><span>Account status</span><strong className={String(status).toLowerCase() === 'active' ? 'ss-active' : ''}>{status}</strong></div><div><span>Last login</span><strong>{formatLogin(profile?.lastLoginAt)}</strong></div></div>}
      </SettingsCard>

      <SettingsCard icon={FiHelpCircle} title="Support & Help" className="ss-support-card">
        <p>Contact details shown here come from your college profile.</p>
        <div className="ss-support-links">{email ? <a href={`mailto:${email}`}><FiMail />{email}</a> : <Unavailable>Support email not configured</Unavailable>}{phone ? <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`}><FiPhone />{phone}</a> : <Unavailable>College phone not configured</Unavailable>}<Unavailable>Help center not configured</Unavailable></div>
      </SettingsCard>
    </div>
    {passwordOpen && <FacultyChangePassword onClose={() => setPasswordOpen(false)} />}
  </main>
}
