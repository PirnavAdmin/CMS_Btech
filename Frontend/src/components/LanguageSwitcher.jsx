import { FiGlobe } from 'react-icons/fi'
import { LANGUAGE_OPTIONS, useLanguage } from '../context/LanguageContext.jsx'
import './LanguageSwitcher.css'

export default function LanguageSwitcher({ className = '' }) {
  const { language, setLanguage, t } = useLanguage()
  return <label className={`language-switcher ${className}`.trim()}>
    <FiGlobe aria-hidden="true" />
    <span className="language-switcher__label">{t('Language')}</span>
    <select value={language} onChange={event => setLanguage(event.target.value)} aria-label={t('Language')}>
      {LANGUAGE_OPTIONS.map(option => <option key={option.code} value={option.code}>{option.nativeName}</option>)}
    </select>
  </label>
}
