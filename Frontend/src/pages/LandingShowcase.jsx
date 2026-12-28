import { useEffect, useState } from 'react'
import { FiArrowLeft, FiArrowRight, FiBookOpen, FiCheck, FiCreditCard, FiUsers } from 'react-icons/fi'
import AdminDashboardMock from './AdminDashboardMock.jsx'

const slides = [
  { title: 'One clear view of your institution', label: 'College admin dashboard', type: 'dashboard', Icon: FiUsers },
  { title: 'Keep classes and teaching tasks on track', label: 'Faculty dashboard', type: 'faculty', Icon: FiBookOpen },
  { title: 'Give learners a clear view of what comes next', label: 'Student dashboard', type: 'students', Icon: FiUsers },
  { title: 'Make financial workflows easier to follow', label: 'Accountant dashboard', type: 'finance', Icon: FiCreditCard },
  { title: 'Help campus teams manage daily operations', label: 'Staff dashboard', type: 'staff', Icon: FiCheck },
]

function ProductPreview({ type }) {
  if (type === 'dashboard') return <AdminDashboardMock />
  if (type === 'faculty') return <div className="plp-showcase-screen plp-showcase-faculty" role="img" aria-label="Faculty teaching dashboard preview">
    <header><span className="plp-showcase-brand"><FiBookOpen /> Pirnav CMS</span><span className="plp-showcase-user">Faculty workspace</span></header>
    <div className="plp-showcase-body"><aside><b>Teaching</b><span>My classes</span><span>Attendance</span><span>Gradebook</span><span>Timetable</span></aside><section><small>FACULTY DASHBOARD</small><h3>Good morning, Alex</h3><p>Your classes and teaching tasks for today.</p><div className="plp-showcase-metrics"><article><small>My classes</small><b>6</b><em>Across 3 semesters</em></article><article><small>Students</small><b>184</b><em>In your classes</em></article><article><small>Attendance</small><b>92%</b><em>This month</em></article></div><div className="plp-showcase-table"><b>Today’s schedule</b>{[['09:00','Computer Science','Room 204'],['11:00','Data Structures','Lab 2'],['14:00','Project review','Room 108']].map(([time,course,room])=><div key={course}><span className="plp-showcase-avatar">{time.slice(0,2)}</span><span><b>{course}</b><small>{room}</small></span><em>{time}</em></div>)}</div></section></div>
  </div>
  if (type === 'students') return <div className="plp-showcase-screen plp-showcase-students" role="img" aria-label="Student dashboard preview">
    <header><span className="plp-showcase-brand"><FiBookOpen /> Pirnav CMS</span><span className="plp-showcase-user">Student portal</span></header>
    <div className="plp-showcase-body"><aside><b>My campus</b><span>My dashboard</span><span>Attendance</span><span>Courses</span><span>Exams & results</span></aside><section><small>STUDENT DASHBOARD</small><h3>Welcome back, Aarav</h3><p>Your academic updates and next steps at a glance.</p><div className="plp-showcase-metrics"><article><small>Attendance</small><b>92%</b><em>This semester</em></article><article><small>My subjects</small><b>6</b><em>Current term</em></article><article><small>Assignments</small><b>3</b><em>Due this week</em></article></div><div className="plp-showcase-table"><b>Coming up</b>{[['09:00','Data Structures','Today · Room 204'],['12 Jan','Midterm examination','Hall B'],['14 Jan','Library return','2 books']].map(([when,item,detail])=><div key={item}><span className="plp-showcase-avatar">{when.slice(0,2)}</span><span><b>{item}</b><small>{detail}</small></span><em>{when}</em></div>)}</div></section></div>
  </div>
  if (type === 'staff') return <div className="plp-showcase-screen plp-showcase-staff" role="img" aria-label="Staff duty, attendance, and campus updates dashboard preview">
    <header><span className="plp-showcase-brand"><FiCheck /> Pirnav CMS</span><span className="plp-showcase-user">Staff workspace</span></header>
    <div className="plp-showcase-body"><aside><b>Staff portal</b><span>Dashboard</span><span>Duty roster</span><span>Notices</span><span>Meetings</span></aside><section><small>STAFF DASHBOARD</small><h3>Your campus day at a glance</h3><p>Assigned duties, shift details and college updates.</p><div className="plp-showcase-metrics"><article><small>Today duties</small><b>4</b><em>Across campus</em></article><article><small>Attendance</small><b>Present</b><em>Current shift</em></article><article><small>Meetings</small><b>2</b><em>Coming up</em></article></div><div className="plp-showcase-table"><b>Today’s updates</b>{[['08:30','Engineering block opening','Duty roster'],['11:00','Examination hall support','Assigned duty'],['14:30','Department meeting','Campus calendar']].map(([time,item,detail])=><div key={item}><span className="plp-showcase-avatar">{time.slice(0,2)}</span><span><b>{item}</b><small>{detail}</small></span><em>{time}</em></div>)}</div></section></div>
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
