import { useEffect, useState } from 'react'
import { FiArrowLeft, FiArrowRight, FiBookOpen, FiCheck, FiCreditCard, FiUsers } from 'react-icons/fi'
import AdminDashboardMock from './AdminDashboardMock.jsx'

const slides = [
  { title: 'One clear view of your institution', label: 'Institution overview', type: 'dashboard', Icon: FiUsers },
  { title: 'Keep every student journey moving', label: 'Admissions & student services', type: 'students', Icon: FiBookOpen },
  { title: 'Make financial workflows easier to follow', label: 'Finance & collections', type: 'finance', Icon: FiCreditCard },
]

function ProductPreview({ type }) {
  if (type === 'dashboard') return <AdminDashboardMock />
  if (type === 'students') return <div className="plp-showcase-screen plp-showcase-students" role="img" aria-label="Student admissions dashboard preview">
    <header><span className="plp-showcase-brand"><FiBookOpen /> Pirnav CMS</span><span className="plp-showcase-user">Demo Admin</span></header>
    <div className="plp-showcase-body"><aside><b>Admissions</b><span>Student records</span><span>Applications</span><span>Academic setup</span><span>Reports</span></aside><section><small>STUDENT MANAGEMENT</small><h3>Admissions overview</h3><p>Track applicants and next steps from one workspace.</p><div className="plp-showcase-metrics"><article><small>Applications</small><b>248</b><em>↑ 12% this term</em></article><article><small>In review</small><b>36</b><em>Across 4 programs</em></article><article><small>Offers sent</small><b>184</b><em>74% of applicants</em></article></div><div className="plp-showcase-table"><b>Recent applications</b>{[['Aarav Mehta','Computer Science','Review'],['Mira Shah','Business Studies','Documents'],['Dev Patel','Engineering','Offer sent']].map(([name,course,status])=><div key={name}><span className="plp-showcase-avatar">{name[0]}</span><span><b>{name}</b><small>{course}</small></span><em>{status}</em></div>)}</div></section></div>
  </div>
  return <div className="plp-showcase-screen plp-showcase-finance" role="img" aria-label="Finance and collections dashboard preview">
    <header><span className="plp-showcase-brand"><FiCreditCard /> Pirnav CMS</span><span className="plp-showcase-user">Finance workspace</span></header>
    <div className="plp-showcase-body"><aside><b>Finance</b><span>Overview</span><span>Fee structures</span><span>Collections</span><span>Receipts</span></aside><section><small>FINANCE & PAYROLL</small><h3>Collections at a glance</h3><p>Stay on top of dues, receipts and campus finance activity.</p><div className="plp-showcase-metrics"><article><small>Collected</small><b>₹28.4L</b><em>↑ 8% this month</em></article><article><small>Pending dues</small><b>₹6.2L</b><em>Across 312 students</em></article><article><small>Receipts</small><b>1,284</b><em>Current academic year</em></article></div><div className="plp-showcase-chart"><div><b>Collection trend</b><small>Last 6 months</small></div><div className="plp-showcase-bars">{[43,61,50,78,65,92,73,100,81,88,69,96].map((height,index)=><i key={index} style={{height:`${height}%`}} />)}</div><div className="plp-showcase-legend"><span><i /> Fee collection</span><span><FiCheck /> Updated today</span></div></div></section></div>
  </div>
}

export default function LandingShowcase() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setInterval(() => setActive(current => (current + 1) % slides.length), 6000)
    return () => window.clearInterval(timer)
  }, [paused])
  const previous = () => setActive(current => (current - 1 + slides.length) % slides.length)
  const next = () => setActive(current => (current + 1) % slides.length)
  const slide = slides[active]
  const Icon = slide.Icon
  return <section className="plp-showcase" aria-label="Pirnav CMS product preview" aria-live="off" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false) }}>
    <div className="plp-showcase-frame">
      <div className="plp-showcase-image" key={slide.type}><ProductPreview type={slide.type} /></div>
      <span className="plp-preview-badge plp-preview-badge-admin"><Icon /> {slide.label}</span>
      <span className="plp-preview-badge plp-preview-badge-student"><FiCheck /> Connected workflows</span>
      <div className="plp-showcase-caption"><span className="plp-showcase-caption-icon"><Icon /></span><div><small>PRODUCT PREVIEW · {String(active + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</small><b>{slide.title}</b></div><div className="plp-showcase-controls"><button type="button" onClick={previous} aria-label="Previous product preview"><FiArrowLeft /></button><button type="button" onClick={next} aria-label="Next product preview"><FiArrowRight /></button></div></div>
      <div className="plp-showcase-dots" role="group" aria-label="Choose product preview">{slides.map((item,index)=><button key={item.type} type="button" className={index===active?'active':''} onClick={()=>setActive(index)} aria-label={`Show ${item.label} preview`} aria-pressed={index===active} />)}</div>
    </div>
  </section>
}
