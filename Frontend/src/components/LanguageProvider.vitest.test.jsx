import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LANGUAGE_OPTIONS, LanguageProvider, useLanguage } from '../context/LanguageContext.jsx'

function Probe() {
  const { language, setLanguage, t } = useLanguage()
  return <div>
    <output aria-label="Selected language">{language}</output>
    <output aria-label="Translated settings">{t('Notification Settings')}</output>
    <select aria-label="Choose language" value={language} onChange={event => setLanguage(event.target.value)}>
      {LANGUAGE_OPTIONS.map(option => <option key={option.code} value={option.code}>{option.nativeName}</option>)}
    </select>
  </div>
}

const mount = () => render(<LanguageProvider><Probe /></LanguageProvider>)

describe('LanguageProvider', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); document.documentElement.removeAttribute('lang') })

  it('defaults to English and falls back safely for unsupported saved languages', () => {
    localStorage.setItem('pirnav-language', 'ta')
    mount()
    expect(screen.getByLabelText('Selected language').textContent).toBe('en')
    expect(screen.getByLabelText('Translated settings').textContent).toBe('Notification Settings')
  })

  it.each([
    ['te', 'నోటిఫికేషన్ సెట్టింగ్‌లు', 'te-IN'],
    ['hi', 'सूचना सेटिंग', 'hi-IN'],
    ['en', 'Notification Settings', 'en'],
  ])('switches to %s immediately and persists it across mounts', (code, label, htmlLang) => {
    const view = mount()
    fireEvent.change(screen.getByLabelText('Choose language'), { target: { value: code } })
    expect(screen.getByLabelText('Translated settings').textContent).toBe(label)
    expect(document.documentElement.lang).toBe(htmlLang)
    expect(localStorage.getItem('pirnav-language')).toBe(code)
    view.unmount()
    mount()
    expect(screen.getByLabelText('Selected language').textContent).toBe(code)
    expect(screen.getByLabelText('Translated settings').textContent).toBe(label)
  })
})
