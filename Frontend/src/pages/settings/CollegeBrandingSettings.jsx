import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, RotateCcw, Save } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { useAcademic } from '../../context/AcademicContext'
import { globalSettingsApi } from '../../api/apiEndpoints'
import { fetchCollegeLogo, getCollegeLogoUrl, isBackendCollegeLogo } from '../../auth/collegeApi'
import { collegeLogoValue } from '../../utils/collegeLogo'
import {
  BRANDING_DEFAULTS,
  readCollegeBranding,
  resetCollegeBranding,
  saveCollegeBranding,
} from '../../utils/collegeBranding'
import './CollegeBrandingSettings.css'

const LINE_CONFIGS = [
  {
    key: 'firstLine',
    label: 'Line 1 · College Name',
    hint: 'Managed in College Profile',
    minSize: 11,
    maxSize: 22,
  },
  {
    key: 'secondLine',
    label: 'Line 2 · Subtitle',
    hint: 'Shown below college name',
    placeholder: 'e.g. College Administration',
    minSize: 9,
    maxSize: 16,
  },
  {
    key: 'tagline',
    label: 'Line 3 · Tagline',
    hint: 'Optional third line',
    placeholder: 'e.g. KNOWLEDGE • DISCIPLINE • EXCELLENCE',
    minSize: 8,
    maxSize: 14,
  },
]

const COLOR_PRESETS = [
  { id: 'classic', label: 'Classic', firstLineColor: '#111827', secondLineColor: '#4b5563', taglineColor: '#6b7280' },
  { id: 'emerald', label: 'Emerald', firstLineColor: '#0f3a36', secondLineColor: '#1f6f5c', taglineColor: '#64748b' },
  { id: 'navy', label: 'Navy', firstLineColor: '#1e3a8a', secondLineColor: '#475569', taglineColor: '#64748b' },
  { id: 'contrast', label: 'Contrast', firstLineColor: '#000000', secondLineColor: '#374151', taglineColor: '#4b5563' },
]

export default function CollegeBrandingSettings() {
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const collegeName = selectedCollege?.collegeName || selectedCollege?.name || selectedCollege?.CollegeName || 'College'
  const collegeCode = selectedCollege?.collegeCode || selectedCollege?.code || selectedCollege?.CollegeCode || ''
  const collegeInitial = collegeName.trim().charAt(0).toUpperCase() || 'C'
  const collegeLogoUrl = getCollegeLogoUrl(selectedCollegeId, collegeLogoValue(selectedCollege), [collegeCode, collegeName])

  const [savedSnapshot, setSavedSnapshot] = useState(() => readCollegeBranding(selectedCollegeId, collegeName))
  const [draft, setDraft] = useState(() => readCollegeBranding(selectedCollegeId, collegeName))
  const [collegeBrandLogo, setCollegeBrandLogo] = useState('')
  const [notice, setNotice] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const initial = readCollegeBranding(selectedCollegeId, collegeName)
    setSavedSnapshot(initial)
    setDraft(initial)
    setNotice(null)
    if (!selectedCollegeId) return undefined
    let active = true
    globalSettingsApi.getBranding(selectedCollegeId)
      .then((serverBranding) => {
        if (!active || !serverBranding?.updatedAt) return
        const synced = saveCollegeBranding(selectedCollegeId, serverBranding, collegeName)
        setSavedSnapshot(synced)
        setDraft(synced)
      })
      .catch(() => {})
    return () => { active = false }
  }, [selectedCollegeId, collegeName])

  useEffect(() => {
    setCollegeBrandLogo('')
    if (!selectedCollegeId || !collegeLogoUrl) return undefined
    let active = true
    let objectUrl = ''
    if (!isBackendCollegeLogo(collegeLogoUrl)) {
      setCollegeBrandLogo(collegeLogoUrl)
      return undefined
    }
    fetchCollegeLogo(collegeLogoUrl)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setCollegeBrandLogo(objectUrl)
      })
      .catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [selectedCollegeId, collegeLogoUrl])

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSnapshot),
    [draft, savedSnapshot],
  )

  const handleSave = async (event) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const normalized = saveCollegeBranding(selectedCollegeId, draft, collegeName)
      if (selectedCollegeId) {
        await globalSettingsApi.saveBranding(normalized, selectedCollegeId)
      }
      setSavedSnapshot(normalized)
      setDraft(normalized)
      setNotice({ type: 'success', text: 'Portal & sidebar branding saved to server and applied live.' })
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Unable to save branding to server.' })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    if (saving) return
    setSaving(true)
    try {
      const defaults = resetCollegeBranding(selectedCollegeId, collegeName)
      if (selectedCollegeId) {
        await globalSettingsApi.saveBranding(defaults, selectedCollegeId)
      }
      setSavedSnapshot(defaults)
      setDraft(defaults)
      setNotice({ type: 'success', text: 'Branding reset to default college name and initial.' })
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Unable to reset branding on server.' })
    } finally {
      setSaving(false)
    }
  }

  const applyPreset = (preset) => {
    setDraft((prev) => ({
      ...prev,
      firstLineColor: preset.firstLineColor,
      secondLineColor: preset.secondLineColor,
      taglineColor: preset.taglineColor,
    }))
  }

  const previewLogoSrc = draft.logoDataUrl || collegeBrandLogo

  return (
    <DashboardLayout>
      <main className="configuration-workspace branding-settings-page">
        <form className="branding-settings-form" onSubmit={handleSave}>
          <div className="branding-settings__header">
            <div>
              <h1>Portal &amp; Sidebar Branding</h1>
              <p>Customize your top-left sidebar logo size, text lines, colors, and alignment.</p>
            </div>
            <div className="branding-settings__actions">
              {isDirty && <span className="branding-dirty-badge">Unsaved changes</span>}
              <Link className="erp-btn erp-btn--secondary" to="/settings">
                <ArrowLeft size={15} aria-hidden="true" /> Back to Global Settings
              </Link>
              <button type="button" className="erp-btn erp-btn--secondary" onClick={handleReset}>
                <RotateCcw size={15} aria-hidden="true" /> Reset All
              </button>
              <button type="submit" className="erp-btn erp-btn--primary">
                <Save size={15} aria-hidden="true" /> Save Branding
              </button>
            </div>
          </div>

          {notice && (
            <div className={`branding-settings__notice ${notice.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
              {notice.text}
            </div>
          )}

          {/* Top Compact Preview + Logo & Presets Bar */}
          <section className="branding-card branding-topbar" aria-label="Live sidebar preview and quick controls">
            <div className="branding-topbar__preview">
              <div className="branding-eyebrow">Live Sidebar Header Preview</div>
              <div className="branding-preview-pill">
                <div
                  className="branding-preview-mark"
                  style={{
                    width: `${draft.logoSize}px`,
                    height: `${draft.logoSize}px`,
                    fontSize: `${Math.round(draft.logoSize * 0.45)}px`,
                  }}
                >
                  {previewLogoSrc ? <img src={previewLogoSrc} alt="College logo preview" /> : collegeInitial}
                </div>
                <div className="branding-preview-copy">
                  <span
                    style={{
                      color: draft.firstLineColor,
                      fontSize: `${draft.firstLineSize}px`,
                      fontWeight: draft.firstLineWeight,
                      textAlign: draft.firstLineAlign,
                    }}
                  >
                    {draft.firstLineText || collegeName}
                  </span>
                  {draft.secondLineText && (
                    <span
                      style={{
                        color: draft.secondLineColor,
                        fontSize: `${draft.secondLineSize}px`,
                        fontWeight: draft.secondLineWeight,
                        textAlign: draft.secondLineAlign,
                      }}
                    >
                      {draft.secondLineText}
                    </span>
                  )}
                  {draft.taglineText && (
                    <span
                      style={{
                        color: draft.taglineColor,
                        fontSize: `${draft.taglineSize}px`,
                        fontWeight: draft.taglineWeight,
                        textAlign: draft.taglineAlign,
                      }}
                    >
                      {draft.taglineText}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="branding-topbar__controls">
              <div className="branding-mini-block">
                <div className="branding-mini-head">
                  <label htmlFor="branding-logo-size">Logo Size · <strong>{draft.logoSize}px</strong></label>
                  <button
                    type="button"
                    className="branding-link-btn"
                    onClick={() => setDraft((prev) => ({ ...prev, logoSize: BRANDING_DEFAULTS.logoSize }))}
                  >
                    Default
                  </button>
                </div>
                <input
                  id="branding-logo-size"
                  type="range"
                  min={28}
                  max={56}
                  value={draft.logoSize}
                  onChange={(e) => setDraft((prev) => ({ ...prev, logoSize: Number(e.target.value) }))}
                />
                <span className="branding-muted-note">
                  Change logo image in <Link to="/college-profile">College Profile</Link>.
                </span>
              </div>

              <div className="branding-mini-block">
                <div className="branding-mini-head">
                  <span className="branding-mini-label">Color Presets</span>
                </div>
                <div className="branding-preset-pills">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="branding-preset-chip"
                      onClick={() => applyPreset(preset)}
                    >
                      <span className="branding-preset-dots" aria-hidden="true">
                        <i style={{ background: preset.firstLineColor }} />
                        <i style={{ background: preset.secondLineColor }} />
                        <i style={{ background: preset.taglineColor }} />
                      </span>
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Compact Single-Card Typography Table */}
          <section className="branding-card branding-lines-card" aria-label="Sidebar text lines">
            <div className="branding-lines-head">
              <div>
                <h2>Sidebar Text &amp; Typography</h2>
                <p>Configure text, font size, weight, color, and alignment for each line.</p>
              </div>
            </div>

            <div className="branding-lines-list">
              {LINE_CONFIGS.map((line) => {
                const textKey = `${line.key}Text`
                const sizeKey = `${line.key}Size`
                const weightKey = `${line.key}Weight`
                const colorKey = `${line.key}Color`
                const alignKey = `${line.key}Align`

                return (
                  <div className="branding-line-row" key={line.key}>
                    <div className="branding-line-info">
                      <div className="branding-line-title">{line.label}</div>
                      <div className="branding-line-hint">
                        {line.key === 'firstLine' ? (
                          <Link to="/college-profile">Edit in College Profile</Link>
                        ) : (
                          line.hint
                        )}
                      </div>
                    </div>

                    <div className="branding-line-text">
                      {line.key === 'firstLine' ? (
                        <div className="branding-readonly-pill" title={collegeName}>
                          {collegeName}
                        </div>
                      ) : (
                        <input
                          id={`branding-${line.key}-text`}
                          type="text"
                          maxLength={60}
                          value={draft[textKey]}
                          placeholder={line.placeholder}
                          aria-label={`${line.label} display text`}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [textKey]: e.target.value }))}
                        />
                      )}
                    </div>

                    <div className="branding-line-style">
                      <select
                        id={`branding-${line.key}-size`}
                        aria-label={`${line.label} font size`}
                        value={draft[sizeKey]}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [sizeKey]: Number(e.target.value) }))}
                      >
                        {Array.from({ length: line.maxSize - line.minSize + 1 }, (_, i) => line.minSize + i).map((sz) => (
                          <option key={sz} value={sz}>{sz}px</option>
                        ))}
                      </select>

                      <select
                        id={`branding-${line.key}-weight`}
                        aria-label={`${line.label} font weight`}
                        value={draft[weightKey]}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [weightKey]: e.target.value }))}
                      >
                        <option value="400">Regular</option>
                        <option value="500">Medium</option>
                        <option value="600">Semi-Bold</option>
                        <option value="700">Bold</option>
                        <option value="800">Extra-Bold</option>
                      </select>

                      <label className="branding-color-wrap" htmlFor={`branding-${line.key}-color`}>
                        <input
                          id={`branding-${line.key}-color`}
                          className="branding-color-input"
                          type="color"
                          value={draft[colorKey]}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [colorKey]: e.target.value }))}
                        />
                        <span className="branding-hex-readout">{String(draft[colorKey] || '').toUpperCase()}</span>
                      </label>

                      <div className="branding-align-group" role="group" aria-label={`${line.label} alignment`}>
                        <button
                          type="button"
                          className={draft[alignKey] === 'left' ? 'is-active' : ''}
                          onClick={() => setDraft((prev) => ({ ...prev, [alignKey]: 'left' }))}
                          aria-label="Align left"
                        >
                          <AlignLeft size={14} />
                        </button>
                        <button
                          type="button"
                          className={draft[alignKey] === 'center' ? 'is-active' : ''}
                          onClick={() => setDraft((prev) => ({ ...prev, [alignKey]: 'center' }))}
                          aria-label="Align center"
                        >
                          <AlignCenter size={14} />
                        </button>
                        <button
                          type="button"
                          className={draft[alignKey] === 'right' ? 'is-active' : ''}
                          onClick={() => setDraft((prev) => ({ ...prev, [alignKey]: 'right' }))}
                          aria-label="Align right"
                        >
                          <AlignRight size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="branding-row-reset"
                        title={`Reset ${line.label}`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            [sizeKey]: BRANDING_DEFAULTS[sizeKey],
                            [weightKey]: BRANDING_DEFAULTS[weightKey],
                            [colorKey]: BRANDING_DEFAULTS[colorKey],
                            [alignKey]: BRANDING_DEFAULTS[alignKey],
                            ...(line.key !== 'firstLine' ? { [textKey]: BRANDING_DEFAULTS[textKey] } : {}),
                          }))
                        }
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </form>
      </main>
    </DashboardLayout>
  )
}
