import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ImagePlus, RotateCcw, Save } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { useAcademic } from '../../context/AcademicContext'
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
    subtitle: 'Main college name displayed in the top-left sidebar.',
    placeholder: 'e.g. Raghavendra Engineering College',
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
    subtitle: 'Optional third underline below the subtitle.',
    placeholder: 'e.g. KNOWLEDGE • DISCIPLINE • EXCELLENCE',
    minSize: 8,
    maxSize: 14,
  },
]

export default function CollegeBrandingSettings() {
  const { selectedCollegeId, selectedCollege } = useAcademic()
  const collegeName = selectedCollege?.collegeName || selectedCollege?.name || selectedCollege?.CollegeName || 'College'
  const collegeInitial = collegeName.trim().charAt(0).toUpperCase() || 'C'

  const [draft, setDraft] = useState(() => readCollegeBranding(selectedCollegeId, collegeName))
  const [notice, setNotice] = useState(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    setDraft(readCollegeBranding(selectedCollegeId, collegeName))
    setNotice(null)
  }, [selectedCollegeId, collegeName])

  const handleLogoUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', text: 'Please select a PNG, JPG, SVG, or WebP image.' })
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'Logo image must be 2 MB or smaller.' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft(prev => ({ ...prev, logoDataUrl: reader.result }))
        setNotice(null)
      }
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const handleSave = (event) => {
    event.preventDefault()
    const saved = saveCollegeBranding(selectedCollegeId, draft, collegeName)
    setDraft(saved)
    setNotice({ type: 'success', text: 'Portal & sidebar branding saved and applied live.' })
  }

  const handleReset = () => {
    const defaults = resetCollegeBranding(selectedCollegeId, collegeName)
    setDraft(defaults)
    setNotice({ type: 'success', text: 'Branding reset to default college name and initial.' })
  }

  return (
    <DashboardLayout>
    <main className="configuration-workspace branding-settings-page">
    <form className="branding-settings-form" onSubmit={handleSave}>
      <div className="branding-settings__header">
        <div>
          <h1>Portal &amp; Sidebar Branding</h1>
          <p>Customize the top-left college logo, title lines, tagline, sizes, and colors.</p>
        </div>
        <div className="branding-settings__actions">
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

      <section className="branding-preview-card" aria-label="Live sidebar preview">
        <div className="branding-preview-card__meta">
          <div className="branding-preview-card__label">Live Top-Left Sidebar Preview</div>
          <span className="branding-preview-card__hint">Updates your sidebar immediately when you click Save Branding.</span>
        </div>
        <div className="branding-preview-pill">
          <div
            className="branding-preview-mark"
            style={{ width: `${draft.logoSize}px`, height: `${draft.logoSize}px`, fontSize: `${Math.round(draft.logoSize * 0.45)}px` }}
          >
            {draft.logoDataUrl ? <img src={draft.logoDataUrl} alt="College logo preview" /> : collegeInitial}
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
      </section>

      <div className="branding-grid">
        <section className="branding-section-card">
          <h2>Sidebar Logo</h2>
          <p className="branding-section-card__sub">Replaces the top-left initial badge ({collegeInitial}) with your college logo image.</p>
          <div className="branding-logo-row">
            <div className="branding-logo-box">
              {draft.logoDataUrl ? <img src={draft.logoDataUrl} alt="Uploaded sidebar logo" /> : <span>{collegeInitial}</span>}
            </div>
            <div className="branding-upload-controls">
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.svg,.webp"
                hidden
                onChange={handleLogoUpload}
              />
              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => fileInputRef.current?.click()}>
                <ImagePlus size={15} aria-hidden="true" /> Upload Logo
              </button>
              {draft.logoDataUrl && (
                <button
                  type="button"
                  className="erp-btn erp-btn--secondary"
                  onClick={() => setDraft(prev => ({ ...prev, logoDataUrl: '' }))}
                >
                  Remove Logo
                </button>
              )}
            </div>
          </div>
          <div className="branding-range-row">
            <label htmlFor="branding-logo-size">Logo Size ({draft.logoSize}px)</label>
            <input
              id="branding-logo-size"
              type="range"
              min={28}
              max={56}
              value={draft.logoSize}
              onChange={(e) => setDraft(prev => ({ ...prev, logoSize: Number(e.target.value) }))}
            />
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              onClick={() => setDraft(prev => ({ ...prev, logoSize: BRANDING_DEFAULTS.logoSize }))}
            >
              Default
            </button>
          </div>
        </section>

        {LINE_CONFIGS.map((line) => {
          const textKey = `${line.key}Text`
          const sizeKey = `${line.key}Size`
          const weightKey = `${line.key}Weight`
          const colorKey = `${line.key}Color`
          const alignKey = `${line.key}Align`

          return (
            <section className="branding-section-card" key={line.key}>
              <h2>{line.title}</h2>
              <p className="branding-section-card__sub">{line.subtitle}</p>
              <div className="branding-field">
                <label htmlFor={`branding-${line.key}-text`}>Display Text</label>
                <input
                  id={`branding-${line.key}-text`}
                  type="text"
                  value={draft[textKey]}
                  placeholder={line.placeholder}
                  onChange={(e) => setDraft(prev => ({ ...prev, [textKey]: e.target.value }))}
                />
              </div>
              <div className="branding-controls-row">
                <div className="branding-field" style={{ marginBottom: 0 }}>
                  <label htmlFor={`branding-${line.key}-size`}>Size (px)</label>
                  <select
                    id={`branding-${line.key}-size`}
                    value={draft[sizeKey]}
                    onChange={(e) => setDraft(prev => ({ ...prev, [sizeKey]: Number(e.target.value) }))}
                  >
                    {Array.from({ length: line.maxSize - line.minSize + 1 }, (_, i) => line.minSize + i).map(sz => (
                      <option key={sz} value={sz}>{sz}px</option>
                    ))}
                  </select>
                </div>
                <div className="branding-field" style={{ marginBottom: 0 }}>
                  <label htmlFor={`branding-${line.key}-weight`}>Weight</label>
                  <select
                    id={`branding-${line.key}-weight`}
                    value={draft[weightKey]}
                    onChange={(e) => setDraft(prev => ({ ...prev, [weightKey]: e.target.value }))}
                  >
                    <option value="400">Regular</option>
                    <option value="500">Medium</option>
                    <option value="600">Semi-Bold</option>
                    <option value="700">Bold</option>
                    <option value="800">Extra-Bold</option>
                  </select>
                </div>
                <div className="branding-field" style={{ marginBottom: 0 }}>
                  <label htmlFor={`branding-${line.key}-color`}>Color</label>
                  <input
                    id={`branding-${line.key}-color`}
                    className="branding-color-input"
                    type="color"
                    value={draft[colorKey]}
                    onChange={(e) => setDraft(prev => ({ ...prev, [colorKey]: e.target.value }))}
                  />
                </div>
                <div className="branding-field" style={{ marginBottom: 0 }}>
                  <label>Align</label>
                  <div className="branding-align-group" role="group" aria-label={`${line.title} alignment`}>
                    <button
                      type="button"
                      className={draft[alignKey] === 'left' ? 'is-active' : ''}
                      onClick={() => setDraft(prev => ({ ...prev, [alignKey]: 'left' }))}
                      aria-label="Align left"
                    >
                      <AlignLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className={draft[alignKey] === 'center' ? 'is-active' : ''}
                      onClick={() => setDraft(prev => ({ ...prev, [alignKey]: 'center' }))}
                      aria-label="Align center"
                    >
                      <AlignCenter size={14} />
                    </button>
                    <button
                      type="button"
                      className={draft[alignKey] === 'right' ? 'is-active' : ''}
                      onClick={() => setDraft(prev => ({ ...prev, [alignKey]: 'right' }))}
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
    </form>
    </main>
    </DashboardLayout>
  )
}
