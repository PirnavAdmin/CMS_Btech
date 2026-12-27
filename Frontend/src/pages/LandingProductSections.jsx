import { useMemo, useState } from 'react'
import { FiArrowRight, FiCheck, FiChevronDown, FiChevronLeft, FiChevronRight, FiSearch } from 'react-icons/fi'
import './LandingProductPolish.css'

const modules = [
  ['Student & Admissions', 'Admissions, profiles, promotions and student lifecycle workflows.', 'Student'],
  ['Faculty & Staff', 'Faculty records, attendance, workload, payroll and self-service portals.', 'Faculty'],
  ['Academic Management', 'Departments, courses, branches, semesters, sections and subjects.', 'Academics'],
  ['Attendance & Examinations', 'Attendance tracking, marks entry, exam planning and results.', 'Examinations'],
  ['Finance & Payroll', 'Fee structures, collections, receipts, dues, accounting and payslips.', 'Finance'],
  ['Library & Laboratory', 'Library circulation, laboratory inventory, requests and operations.', 'Campus'],
  ['Placement & Operations', 'Placements, meetings, events, inventory and campus services.', 'Campus'],
  ['College Administration', 'Roles, permissions, colleges, campuses and institutional settings.', 'Administration'],
]
const tour = [
  ['Student admission', 'Capture a student profile, assign academic context and track the admission pipeline.'],
  ['Faculty management', 'Keep faculty records, subjects, attendance and workload connected.'],
  ['Attendance', 'Record attendance and surface shortage information for timely action.'],
  ['Examination results', 'Move from exam configuration and marks entry to published results.'],
  ['Fee collection', 'Configure fees, record collections and keep receipts and dues visible.'],
  ['Campus administration', 'Coordinate users, roles, campuses, facilities and operational services.'],
]
const roleData = {
  'College Admin': ['Configure and oversee the institution from one control center.', ['College setup', 'User permissions', 'Fees and reports']],
  'Teaching Faculty': ['Focus on teaching with connected academic and self-service tools.', ['Attendance', 'Marks entry', 'Timetable and payslips']],
  Students: ['Give learners a clear place for their academic journey and campus services.', ['Profile', 'Attendance', 'Exams and library']],
  Accountant: ['Keep fee, receipt, payroll and accounting workflows organized.', ['Collections', 'Receipts and dues', 'Payroll']],
  Staff: ['Bring operational teams into focused, role-based workspaces.', ['Assigned modules', 'Requests', 'Campus operations']],
  'Super Admin': ['Manage platform-wide institutions, access and product configuration.', ['Organizations', 'Subscriptions', 'Platform controls']],
}

export default function LandingProductSections({ onRequestDemo }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [role, setRole] = useState('College Admin')
  const [tourIndex, setTourIndex] = useState(0)
  const [campus, setCampus] = useState('Main Campus')
  const filtered = useMemo(() => modules.filter(([title, body, group]) => (category === 'All' || group === category) && `${title} ${body}`.toLowerCase().includes(query.toLowerCase())), [category, query])
  return <><span id="roles" className="plp-anchor-target" aria-hidden="true" />
    <section className="plp-explorer" id="interactive-modules"><div className="plp-section-heading"><div><span className="plp-kicker">Explore the platform</span><h2>Find the workflow<br /><em>you care about.</em></h2></div><p>Search and filter the real product areas available across the CMS_BTech platform.</p></div><div className="plp-explorer-tools"><label><FiSearch /><input aria-label="Search modules" placeholder="Search modules" value={query} onChange={event => setQuery(event.target.value)} /></label><div>{['All', 'Student', 'Faculty', 'Academics', 'Finance', 'Examinations', 'Campus', 'Administration'].map(item => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div></div><div className="plp-explorer-grid">{filtered.map(([title, body]) => <article key={title}><span>{title}</span><p>{body}</p><a href="#roles">See the experience <FiArrowRight /></a></article>)}</div>{!filtered.length && <p className="plp-empty">No module matches your search.</p>}</section>
    <section className="plp-role-experience" id="solutions"><div className="plp-section-heading"><div><span className="plp-kicker">One platform, different perspectives</span><h2>See what each team<br /><em>gets from Pirnav.</em></h2></div><p>Public previews use representative product content only. Protected operational screens remain behind authentication.</p></div><div className="plp-role-switcher">{Object.keys(roleData).map(item => <button key={item} className={role === item ? 'active' : ''} onClick={() => setRole(item)}>{item}</button>)}</div><div className="plp-role-experience-panel"><div className="plp-role-preview"><small>pirnav / {role.toLowerCase()}</small><strong>{role === 'College Admin' ? 'Institution overview' : `${role} workspace`}</strong><div><i /><i /><i /><i /></div></div><div><span className="plp-kicker">{role}</span><h3>{roleData[role][0]}</h3><ul>{roleData[role][1].map(item => <li key={item}><FiCheck />{item}</li>)}</ul></div></div></section>
    <section className="plp-campus-interactive" id="multi-campus"><div><span className="plp-kicker">Multi-college, multi-campus</span><h2>Grow without losing clarity.</h2><p>This is a product illustration, not a live tenant selector. Choose a sample campus to see how a campus-aware view can stay organized.</p><select value={campus} onChange={event => setCampus(event.target.value)} aria-label="Choose sample campus"><option>Main Campus</option><option>Campus 2</option><option>Campus 3</option></select><p className="plp-campus-selection">Viewing sample: <b>{campus}</b></p></div><div className="plp-campus-map"><strong>Pirnav CMS</strong><span>College A</span><div><b>Main Campus</b><b>Campus 2</b><b>Campus 3</b></div><span>College B</span><div><b>Main Campus</b><b>Campus 2</b></div></div></section>
    <section className="plp-tour" id="tour"><div className="plp-section-heading"><div><span className="plp-kicker">Guided product tour</span><h2>See how work moves<br /><em>through the platform.</em></h2></div><p>Representative workflows with anonymized sample content. Use the controls to move through the tour.</p></div><div className="plp-tour-panel"><div className="plp-tour-preview"><small>sample workflow / {String(tourIndex + 1).padStart(2, '0')}</small><strong>{tour[tourIndex][0]}</strong><div className="plp-tour-bars"><i /><i /><i /><i /><i /></div></div><div><span className="plp-kicker">Step {tourIndex + 1} of {tour.length}</span><h3>{tour[tourIndex][0]}</h3><p>{tour[tourIndex][1]}</p><div className="plp-tour-controls"><button aria-label="Previous tour step" disabled={tourIndex === 0} onClick={() => setTourIndex(value => value - 1)}><FiChevronLeft /></button><button aria-label="Next tour step" disabled={tourIndex === tour.length - 1} onClick={() => setTourIndex(value => value + 1)}><FiChevronRight /></button><button onClick={() => setTourIndex(0)}>Restart</button></div></div></div></section>
    <section className="plp-pricing" id="pricing"><div className="plp-section-heading centered"><div><span className="plp-kicker">Plans that fit your growth</span><h2>Choose the right starting point.</h2></div><p>Public plan prices are not configured yet. We show Contact Sales until Super Admin publishes approved pricing.</p></div><div className="plp-pricing-grid">{[['Starter', 'For institutions starting their digital journey.', 'Core institutional workflows'], ['Professional', 'For growing colleges with connected teams.', 'Advanced academic and operational workflows'], ['Enterprise', 'For complex multi-campus organizations.', 'Scale, governance and tailored support']].map(([name, body, feature], index) => <article className={index === 1 ? 'featured' : ''} key={name}>{index === 1 && <b className="plp-popular">Popular</b>}<h3>{name}</h3><p>{body}</p><strong>Contact Sales</strong><small>Configured pricing and billing terms will appear here.</small><hr /><span><FiCheck />{feature}</span><span><FiCheck />Role-based access</span><span><FiCheck />Product walkthrough</span><button className="plp-secondary" onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}>Contact Sales <FiArrowRight /></button></article>)}</div></section>
  </>
}
