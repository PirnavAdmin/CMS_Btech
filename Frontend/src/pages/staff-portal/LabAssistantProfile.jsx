import { useState } from 'react'
import { FiEdit2, FiMail, FiMapPin, FiPhone, FiUser } from 'react-icons/fi'
import './lab-assistant-workflows.css'
import './lab-assistant-portal.css'

const PROFILE_KEY = 'cms-lab-assistant-profile-demo-v1'
const BASE_PROFILE = { name: 'Ravi Kumar', employeeId: 'LAB024', designation: 'Lab Assistant', department: 'Computer Science', joiningDate: '15 June 2023', email: 'ravi.kumar@abccollege.edu', phone: '9876543210', reportingOfficer: 'Dr. Suresh Reddy', assignedBlock: 'Block A', employmentType: 'Permanent' }

function loadContact() {
  try { return { email: localStorage.getItem(PROFILE_KEY + ':email') || BASE_PROFILE.email, phone: localStorage.getItem(PROFILE_KEY + ':phone') || BASE_PROFILE.phone } } catch { return { email: BASE_PROFILE.email, phone: BASE_PROFILE.phone } }
}

export default function LabAssistantProfile() {
  const [contact, setContact] = useState(loadContact)
  const [draft, setDraft] = useState(contact)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const profile = BASE_PROFILE

  const save = event => {
    event.preventDefault()
    if (!/^[6-9]\d{9}$/.test(draft.phone)) return setError('Enter a valid 10-digit Indian mobile number.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return setError('Enter a valid email address.')
    setContact(draft); setError(''); setEditing(false); setMessage('Contact details saved in this browser demo.')
    try { localStorage.setItem(PROFILE_KEY + ':email', draft.email); localStorage.setItem(PROFILE_KEY + ':phone', draft.phone) } catch { /* Contact remains available for this visit. */ }
    window.setTimeout(() => setMessage(''), 3000)
  }

  return <div className="la-page"><header className="la-heading"><div><p className="la-eyebrow">STAFF PROFILE</p><h1>My Profile</h1><p>View employment details and update permitted contact information.</p></div></header><div className="la-profile-banner"><div className="la-profile-avatar"><FiUser /></div><div><h2>{profile.name}</h2><p>{profile.designation} · {profile.department}</p><span>{profile.employeeId}</span></div><button className="la-button la-button-secondary" type="button" onClick={() => { setDraft(contact); setEditing(value => !value); setError('') }}><FiEdit2 /> {editing ? 'Cancel edit' : 'Edit contact'}</button></div><DemoBannerLocal />
    <section className="la-profile-grid"><article className="la-card"><h2>Employment information</h2><dl>{[['Employee ID', profile.employeeId], ['Designation', profile.designation], ['Department', profile.department], ['Joining date', profile.joiningDate], ['Reporting officer', profile.reportingOfficer], ['Assigned block', profile.assignedBlock], ['Employment type', profile.employmentType]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></article><article className="la-card"><header><div><h2>Contact information</h2><p>Only your email and phone can be changed here.</p></div></header>{editing ? <form className="la-profile-form" onSubmit={save}><label><FiMail /> Email<input type="email" required value={draft.email} onChange={event => setDraft(value => ({ ...value, email: event.target.value }))} /></label><label><FiPhone /> Phone<input type="tel" required maxLength={10} value={draft.phone} onChange={event => setDraft(value => ({ ...value, phone: event.target.value.replace(/\D/g, '') }))} /></label>{error && <p className="la-profile-error" role="alert">{error}</p>}<button className="la-button" type="submit">Save contact</button></form> : <dl><div><dt><FiMail /> Email</dt><dd>{contact.email}</dd></div><div><dt><FiPhone /> Phone</dt><dd>{contact.phone}</dd></div><div><dt><FiMapPin /> Assigned block</dt><dd>{profile.assignedBlock}</dd></div></dl>}{message && <p className="la-success" role="status">{message}</p>}</article></section></div>
}

function DemoBannerLocal() { return <div className="la-demo" role="note"><strong>Sample profile · Demo only</strong><span>Employment information is illustrative and read-only. Contact edits are saved to this browser only.</span></div> }
