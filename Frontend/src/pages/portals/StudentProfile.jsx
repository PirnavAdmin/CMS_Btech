import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FiAlertCircle, FiBookOpen, FiCamera, FiCheckCircle, FiEdit2, FiFileText, FiInfo, FiMail, FiMapPin, FiPhone, FiUser, FiX } from 'react-icons/fi'
import { API_BASE_URL, profileApi } from '../../api/apiEndpoints'
import './student-profile.css'

const tabs = [
  { id: 'personal', label: 'Personal Details', icon: FiUser },
  { id: 'academic', label: 'Academic Details', icon: FiBookOpen },
  { id: 'contact', label: 'Contact Details', icon: FiPhone },
  { id: 'other', label: 'Other Details', icon: FiFileText },
]
const display = value => value == null || String(value).trim() === '' ? '—' : String(value)
const date = value => {
  if (!value) return '—'
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? String(value).slice(0, 10) : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}
const photoUrl = value => {
  const path = String(value || '').trim()
  if (!path || /^(data:|https?:\/\/)/i.test(path)) return path
  return `${import.meta.env.DEV ? '' : API_BASE_URL}/${path.replace(/^\/+/, '')}`
}
const initials = value => String(value || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'S'
function Details({ rows }) {
  return <dl className="sp-details">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd title={display(value)}>{display(value)}</dd></div>)}</dl>
}

function EditProfileDialog({ profile, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => ({
    ...profile,
    fullName: profile.fullName || '', email: profile.email || '', mobile: profile.mobile || '',
    dateOfBirth: profile.dateOfBirth ? String(profile.dateOfBirth).slice(0, 10) : '',
    gender: profile.gender || '', houseNumber: profile.houseNumber || '', address: profile.address || '',
    pincode: profile.pincode || '', city: profile.city || '', district: profile.district || '', state: profile.state || '',
    permanentHouseNumber: profile.permanentHouseNumber || '', permanentAddress: profile.permanentAddress || '',
    permanentPincode: profile.permanentPincode || '', permanentCity: profile.permanentCity || '',
    permanentDistrict: profile.permanentDistrict || '', permanentState: profile.permanentState || '',
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const update = event => {
    const { name, value } = event.target
    const sanitized = name === 'mobile' ? value.replace(/\D/g, '').slice(0, 10) : ['pincode', 'permanentPincode'].includes(name) ? value.replace(/\D/g, '').slice(0, 6) : value
    setDraft(current => ({ ...current, [name]: sanitized }))
  }
  const save = async event => {
    event.preventDefault()
    if (draft.email && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) return setError('Enter a valid email address.')
    if (draft.mobile && !/^[6-9]\d{9}$/.test(draft.mobile.replace(/\D/g, ''))) return setError('Enter a valid 10-digit mobile number.')
    for (const field of ['pincode', 'permanentPincode']) if (draft[field] && !/^\d{6}$/.test(draft[field])) return setError('Enter a valid 6-digit PIN code.')
    setSaving(true); setError('')
    try {
      const updated = await profileApi.updateProfile(draft)
      await onSaved(updated)
    } catch (reason) { setError(reason.message || 'Your profile could not be saved. Please try again.') }
    finally { setSaving(false) }
  }
  return <div className="sp-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && !saving && onClose()}><section className="sp-modal" role="dialog" aria-modal="true" aria-labelledby="sp-edit-title">
    <header><div><span>MY PROFILE</span><h2 id="sp-edit-title">Edit permitted details</h2><p>Academic identity and enrollment details are managed by your college.</p></div><button type="button" onClick={onClose} disabled={saving} aria-label="Close"><FiX /></button></header>
    <form onSubmit={save}><div className="sp-edit-grid">
      {[["Full name", 'fullName'], ['Email address', 'email'], ['Mobile number', 'mobile'], ['Date of birth', 'dateOfBirth'], ['Gender', 'gender'], ['House / flat number', 'houseNumber'], ['Present address', 'address'], ['Present PIN code', 'pincode'], ['Present city', 'city'], ['Present district', 'district'], ['Present state', 'state'], ['Permanent house / flat number', 'permanentHouseNumber'], ['Permanent address', 'permanentAddress'], ['Permanent PIN code', 'permanentPincode'], ['Permanent city', 'permanentCity'], ['Permanent district', 'permanentDistrict'], ['Permanent state', 'permanentState']].map(([label, name]) => <label key={name} className={['address', 'permanentAddress'].includes(name) ? 'sp-edit-wide' : ''}><span>{label}</span>{name === 'address' || name === 'permanentAddress' ? <textarea name={name} value={draft[name]} onChange={update} rows="2" /> : <input name={name} type={name === 'email' ? 'email' : name === 'dateOfBirth' ? 'date' : 'text'} value={draft[name]} onChange={update} inputMode={['mobile', 'pincode', 'permanentPincode'].includes(name) ? 'numeric' : undefined} />}</label>)}
    </div>{error && <p className="sp-form-error" role="alert">{error}</p>}<footer><button type="button" className="sp-button sp-button-quiet" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="sp-button" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></footer></form>
  </section></div>
}

export default function StudentProfile() {
  const [searchParams] = useSearchParams()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('personal')
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const photoInputRef = useRef(null)
  const latestStudentPhoto = useRef('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const latest = await profileApi.getProfile()
      setProfile(latestStudentPhoto.current ? { ...latest, profileImagePath: latestStudentPhoto.current } : latest)
    }
    catch (reason) { setProfile(null); setError(reason.message || 'Unable to load your profile.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    const updatePhoto = event => {
      const profileImagePath = event.detail?.profileImagePath
      if (!profileImagePath) return
      latestStudentPhoto.current = profileImagePath
      setPhotoFailed(false)
      setProfile(current => current ? { ...current, profileImagePath } : current)
    }
    window.addEventListener('student-profile-photo-updated', updatePhoto)
    return () => window.removeEventListener('student-profile-photo-updated', updatePhoto)
  }, [])
  useEffect(() => { if (!loading && !error && searchParams.get('edit') === '1') setEditing(true) }, [loading, error, searchParams])
  const saveProfile = async updated => {
    const latest = await profileApi.getProfile()
    setProfile(latest || updated); setEditing(false); setNotice('Your profile was updated successfully.')
    window.setTimeout(() => setNotice(''), 3500)
  }
  const uploadProfilePhoto = async event => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a PNG, JPEG, or WebP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Choose an image smaller than 5 MB.')
      return
    }
    setPhotoError('')
    setPhotoUploading(true)
    try {
      const imagePath = await profileApi.uploadPhoto(file)
      if (!imagePath) throw new Error('The profile photo could not be saved. Please try again.')
      latestStudentPhoto.current = imagePath
      setPhotoFailed(false)
      setProfile(current => ({ ...current, profileImagePath: imagePath }))
      setNotice('Profile photo updated successfully.')
      window.setTimeout(() => setNotice(''), 3500)
    } catch (reason) {
      setPhotoError(reason.message || 'The profile photo could not be uploaded. Please try again.')
    } finally {
      setPhotoUploading(false)
    }
  }
  if (loading) return <main className="portal-page sp-page"><div className="sp-state" role="status"><span className="sp-spinner" /><strong>Loading your profile…</strong><p>Retrieving your saved account and academic information.</p></div></main>
  if (error || !profile) return <main className="portal-page sp-page"><header className="sp-heading"><span><FiUser /></span><div><h1>My Profile</h1><p>View and manage your personal and academic details.</p></div></header><div className="sp-state sp-state-error" role="alert"><FiAlertCircle /><strong>Profile information is unavailable</strong><p>{error || 'Your profile could not be loaded.'}</p><button type="button" className="sp-button" onClick={load}>Try again</button></div></main>

  const academicRows = [
    ['College', profile.collegeName], ['College ID', profile.collegeId], ['Registration number', profile.registrationNumber], ['Student ID', profile.studentId],
    ['Course', profile.course], ['Department', profile.department], ['Branch', profile.branch], ['Admission number', profile.admissionNumber || profile.identifier],
    ['Academic year', profile.academicYear || profile.batch], ['Semester', profile.semester], ['Section', profile.section], ['Roll number', profile.rollNumber],
    ['Admission date', date(profile.admissionDate)], ['Student status', profile.academicStatus || profile.status],
  ]
  const personalRows = [
    ['Full name', profile.fullName], ['Date of birth', date(profile.dateOfBirth)], ['Gender', profile.gender], ['Blood group', profile.bloodGroup],
    ['Category', profile.category || profile.studentCategory], ['Nationality', profile.nationality], ['Aadhaar', profile.aadhaarNumber ? `•••• •••• ${String(profile.aadhaarNumber).slice(-4)}` : '—'],
    ['Father’s name', profile.fatherName], ['Mother’s name', profile.motherName],
  ]
  const contactRows = [
    ['Primary email', profile.email], ['Alternate email', profile.alternateEmail], ['Mobile number', profile.mobile], ['Alternate mobile', profile.alternateMobile],
    ['Present address', [profile.houseNumber, profile.address, profile.city, profile.district, profile.state, profile.pincode].filter(Boolean).join(', ')],
    ['Permanent address', [profile.permanentHouseNumber, profile.permanentAddress, profile.permanentCity, profile.permanentDistrict, profile.permanentState, profile.permanentPincode].filter(Boolean).join(', ')],
    ['Emergency contact', profile.emergencyMobile],
  ]
  const otherRows = [
    ['Guardian name', profile.guardianName], ['Guardian contact', profile.guardianMobile], ['Parent email', profile.fatherEmail || profile.motherEmail || profile.guardianEmail],
    ['Communication address', profile.address], ['Profile created', date(profile.createdAt)], ['Last updated', date(profile.updatedAt)],
  ]
  const selectedRows = activeTab === 'personal' ? personalRows : activeTab === 'academic' ? academicRows : activeTab === 'contact' ? contactRows : otherRows
  const status = String(profile.status || 'Unavailable')
  const designation = profile.course ? `${profile.course} Student` : profile.designation || 'Student'

  return <main className="portal-page sp-page">
    <header className="sp-heading"><span><FiUser aria-hidden="true" /></span><div><h1>My Profile</h1><p>View and manage your personal and academic details.</p></div></header>
    {notice && <div className="sp-notice" role="status"><FiCheckCircle />{notice}</div>}
    {photoError && <div className="sp-photo-error" role="alert"><FiAlertCircle />{photoError}</div>}
    <section className="sp-overview">
      <article className="student-portal-profile-identity"><div className="sp-avatar-control"><div className="student-portal-profile-avatar">{profile.profileImagePath && !photoFailed ? <img src={photoUrl(profile.profileImagePath)} alt={`${profile.fullName || 'Student'} profile`} onError={() => setPhotoFailed(true)} /> : <span>{initials(profile.fullName)}</span>}</div><button type="button" className="sp-avatar-upload" aria-label="Upload profile photo" title="Upload profile photo" disabled={photoUploading} onClick={() => photoInputRef.current?.click()}>{photoUploading ? <span className="sp-photo-spinner" aria-hidden="true" /> : <FiCamera aria-hidden="true" />}</button><input ref={photoInputRef} className="sp-photo-input" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose a profile photo" onChange={uploadProfilePhoto} /></div><div className="sp-identity-copy"><span className="sp-kicker">STUDENT PROFILE</span><div className="sp-name-row"><h2>{display(profile.fullName)}</h2><span className={`sp-status ${status.toLowerCase() === 'active' ? 'is-active' : ''}`}>{status}</span></div><p className="sp-designation">{display(designation)}</p><div className="sp-identity-facts"><span><FiUser /> Registration No. <strong>{display(profile.registrationNumber)}</strong></span><span><FiBookOpen /> Student ID <strong>{display(profile.studentId)}</strong></span><span><FiMail /> Email <strong>{display(profile.email)}</strong></span><span><FiPhone /> Mobile <strong>{display(profile.mobile)}</strong></span></div></div><div className="sp-identity-action"><button type="button" className="sp-button" onClick={() => setEditing(true)}><FiEdit2 /> Edit profile</button><span><FiCheckCircle />{profile.profileCompleted === true ? 'Profile complete' : profile.profileCompleted === false ? 'Profile needs attention' : 'Completion status unavailable'}</span></div></article>
    </section>
    <section className="sp-information">
      <nav className="sp-tabs" role="tablist" aria-label="Profile details">{tabs.map(({ id, label, icon: Icon }) => <button key={id} id={`sp-tab-${id}`} type="button" role="tab" aria-selected={activeTab === id} aria-controls="sp-tab-panel" className={activeTab === id ? 'is-active' : ''} onClick={() => setActiveTab(id)}><Icon aria-hidden="true" />{label}</button>)}</nav>
      <section className="sp-panel" id="sp-tab-panel" role="tabpanel" aria-labelledby={`sp-tab-${activeTab}`}>
        <header><span>{activeTab === 'contact' ? <FiMapPin /> : activeTab === 'academic' ? <FiBookOpen /> : activeTab === 'other' ? <FiFileText /> : <FiUser />}</span><div><h2>{tabs.find(tab => tab.id === activeTab)?.label}</h2><p>Information saved on your student account</p></div>{activeTab === 'contact' && <button type="button" className="sp-link-button" onClick={() => setEditing(true)}><FiEdit2 /> Edit contact details</button>}</header>
        <Details rows={selectedRows} />
        {activeTab === 'other' && <div className="sp-documents"><FiFileText /><div><strong>Student documents</strong><p>Document records are not available through the secure self-profile service.</p></div></div>}
      </section>
    </section>
    <aside className="sp-information-note"><FiInfo aria-hidden="true" /><div><strong>Note</strong><p>Keep your profile details updated for smooth communication and academic processes.</p></div></aside>
    {editing && <EditProfileDialog profile={profile} onClose={() => setEditing(false)} onSaved={saveProfile} />}
  </main>
}
