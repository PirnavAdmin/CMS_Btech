import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, RotateCcw, Save } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { useAcademic } from '../../context/AcademicContext'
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
    title: 'First Line Text',
    subtitle: 'Official college name (rename in College Profile).',
    minSize: 11,
    maxSize: 22,
  },
  {
    key: 'secondLine',
    title: 'Second Line Text',
    subtitle: 'Subtitle shown directly below the college name.',
    placeholder: 'e.g. College Administration',
    minSize: 9,
    maxSize: 16,
  },
  {
    key: 'tagline',
    title: 'Tagline Text (Optional)',
    subtitle: 'Optional third line below the subtitle.',
    placeholder: 'e.g. KNOWLEDGE • DISCIPLINE • EXCELLENCE',
    minSize: 8,
    maxSize: 14,
  },
]

const COLOR_PRESETS = [
  {
    id: 'classic',
    label: 'Classic Slate',
    firstLineColor: '#111827',
    secondLineColor: '#4b5563',
    taglineColor: '#6b7280',
  },
  {
    id: 'emerald',
    label: 'Emerald Brand',
    firstLineColor: '#0f3a36',
    secondLineColor: '#1f6f5c',
    taglineColor: '#64748b',
  },
  {
    id: 'navy',
    label: 'Royal Navy',
    firstLineColor: '#1e3a8a',
    secondLineColor: '#475569',
    taglineColor: '#64748b',
  },
  {
    id: 'contrast',
    label: 'High Contrast',
    firstLineColor: '#000000',
    secondLineColor: '#374151',
    taglineColor: '#4b5563',
  },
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

  useEffect(() => {
    const initial = readCollegeBranding(selectedCollegeId, collegeName)
    setSavedSnapshot(initial)
    setDraft(initial)
    setNotice(null)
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

  const handleSave = (event) => {
    event.preventDefault()
    const saved = saveCollegeBranding(selectedCollegeId, draft, collegeName)
    setSavedSnapshot(saved)
    setDraft(saved)
    setNotice({ type: 'success', text: 'Portal & sidebar branding saved and applied live.' })
  }

  const handleReset = () => {
    const defaults = resetCollegeBranding(selectedCollegeId, collegeName)
    setSavedSnapshot(defaults)
    setDraft(defaults)
    setNotice({ type: 'success', text: 'Branding reset to default college name and initial.' })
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
              <p>Customize the top-left sidebar logo size, title lines, tagline, colors, and alignment.</p>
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

          <div className="branding-workspace">
            <aside className="branding-sidebar-col">
              <section className="branding-section-card branding-preview-panel" aria-label="Live sidebar preview">
                <div className="branding-card-head">
                  <div>
                    <div className="branding-preview-card__label">Live Sidebar Preview</div>
                    <p className="branding-section-card__sub">Updates live as you edit; click Save Branding to apply.</p>
                  </div>
                </div>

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

                <div className="branding-divider" />

                <div className="branding-range-block">
                  <div className="branding-range-head">
                    <label htmlFor="branding-logo-size">Sidebar Logo Size ({draft.logoSize}px)</label>
                    <button
                      type="button"
                      className="branding-link-btn"
                      onClick={() => setDraft((prev) => ({ ...prev, logoSize: BRANDING_DEFAULTS.logoSize }))}
                    >
                      Default ({BRANDING_DEFAULTS.logoSize}px)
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
                  <p className="branding-section-card__sub">
                    Upload or change logo image in <Link to="/college-profile">College Profile</Link>.
                  </p>
                </div>

                <div className="branding-divider" />

                <div className="branding-presets-block">
                  <div className="branding-preview-card__label">Quick Color Presets</div>
                  <div className="branding-preset-grid">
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
              </section>
            </aside>

            <div className="branding-lines-col">
              {LINE_CONFIGS.map((line) => {
                const textKey = `${line.key}Text`
                const sizeKey = `${line.key}Size`
                const weightKey = `${line.key}Weight`
                const colorKey = `${line.key}Color`
                const alignKey = `${line.key}Align`

                return (
                  <section className="branding-section-card branding-line-card" key={line.key}>
                    <div className="branding-card-head">
                      <div>
                        <h2>{line.title}</h2>
                        <p className="branding-section-card__sub">
                          {line.key === 'firstLine' ? (
                            <>Official name: <strong>{collegeName}</strong> — edit in <Link to="/college-profile">College Profile</Link>.</>
                          ) : (
                            line.subtitle
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="branding-link-btn"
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

                    {line.key !== 'firstLine' && (
                      <div className="branding-field">
                        <div className="branding-field__label-row">
                          <label htmlFor={`branding-${line.key}-text`}>Display Text</label>
                          <span className="branding-char-count">{(draft[textKey] || '').length}/60</span>
                        </div>
                        <input
                          id={`branding-${line.key}-text`}
                          type="text"
                          maxLength={60}
                          value={draft[textKey]}
                          placeholder={line.placeholder}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [textKey]: e.target.value }))}
                        />
                      </div>
                    )}

                    <div className="branding-controls-row">
                      <div className="branding-field">
                        <label htmlFor={`branding-${line.key}-size`}>Size</label>
                        <select
                          id={`branding-${line.key}-size`}
                          value={draft[sizeKey]}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [sizeKey]: Number(e.target.value) }))}
                        >
                          {Array.from({ length: line.maxSize - line.minSize + 1 }, (_, i) => line.minSize + i).map((sz) => (
                            <option key={sz} value={sz}>{sz}px</option>
                          ))}
                        </select>
                      </div>

                      <div className="branding-field">
                        <label htmlFor={`branding-${line.key}-weight`}>Weight</label>
                        <select
                          id={`branding-${line.key}-weight`}
                          value={draft[weightKey]}
                          onChange={(e) => setDraft((prev) => ({ ...prev, [weightKey]: e.target.value }))}
                        >
                          <option value="400">Regular</option>
                          <option value="500">Medium</option>
                          <option value="600">Semi-Bold</option>
                          <option value="700">Bold</option>
                          <option value="800">Extra-Bold</option>
                        </select>
                      </div>

                      <div className="branding-field">
                        <label htmlFor={`branding-${line.key}-color`}>Color</label>
                        <div className="branding-color-wrap">
                          <input
                            id={`branding-${line.key}-color`}
                            className="branding-color-input"
                            type="color"
                            value={draft[colorKey]}
                            onChange={(e) => setDraft((prev) => ({ ...prev, [colorKey]: e.target.value }))}
                          />
                          <span className="branding-hex-readout">{String(draft[colorKey] || '').toUpperCase()}</span>
                        </div>
                      </div>

                      <div className="branding-field">
                        <label>Align</label>
                        <div className="branding-align-group" role="group" aria-label={`${line.title} alignment`}>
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
                      </div>
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        </form>
      </main>
    </DashboardLayout>
  )
}
