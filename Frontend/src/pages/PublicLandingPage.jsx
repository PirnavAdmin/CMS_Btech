import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiCheck, FiMenu, FiX } from 'react-icons/fi'
import PlatformLogo from '../components/PlatformLogo.jsx'
import ThemeToggle from '../components/ThemeToggle'
import RequestDemo from '../components/RequestDemo'
import AdminDashboardMock from './AdminDashboardMock.jsx'
import LandingProductSections from './LandingProductSections.jsx'
import { publicLandingApi } from '../api/apiEndpoints.js'
import './PublicLandingPage.css'
import './PublicLandingLogo.css'
import './PublicLandingProjectTheme.css'
import './LandingProductSections.css'
import './AdminDashboardPreview.css'
import './DashboardPreviewMount.css'

const navItems = [['home','Home'],['features','Why Pirnav'],['interactive-modules','Modules'],['solutions','Solutions'],['multi-campus','Multi-Campus'],['tour','Product Tour'],['pricing','Pricing'],['contact','Contact']]
export default function PublicLandingPage() {
  const [menu, setMenu] = useState(false); const [demoOpen, setDemoOpen] = useState(false); const [landing, setLanding] = useState(null)
  useEffect(() => { document.title = 'Pirnav CMS | College Management System'; let active = true; publicLandingApi.get().then(data => { if (active && data) setLanding(data) }).catch(() => {}); return () => { active = false } }, [])
  const openModules = () => document.getElementById('interactive-modules')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return <main className="plp" data-landing-api={landing ? 'connected' : 'fallback'}>
    <header className="plp-nav"><Link to="/" className="plp-brand"><PlatformLogo /><span><b>Pirnav CMS</b><small>College Management System</small></span></Link><nav className={menu ? 'is-open' : ''}>{navItems.map(([id,label]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>{label}</a>)}</nav><div className="plp-nav-actions"><ThemeToggle /><Link to="/login" className="plp-login">Login</Link><button className="plp-demo-button" onClick={() => setDemoOpen(true)}>Request Demo <FiArrowRight /></button><button className="plp-menu" aria-label="Toggle menu" onClick={() => setMenu(v => !v)}>{menu ? <FiX /> : <FiMenu />}</button></div></header>
    <section className="plp-hero" id="home"><div className="plp-hero-copy"><span className="plp-kicker">A complete digital operating system for institutions</span><h1>One platform.<br /><em>Every campus.</em><br />Complete control.</h1><p>Transform your institution with a unified platform for students, faculty, academics, examinations, finance and campus operations.</p><div className="plp-actions"><button className="plp-primary" onClick={() => setDemoOpen(true)}>Request a Demo <FiArrowRight /></button><a className="plp-secondary" href="#features">Explore Features <FiArrowRight /></a></div><div className="plp-proof"><span><FiCheck /> Role-based by design</span><span><FiCheck /> Built to scale</span><span><FiCheck /> One connected workspace</span></div></div><div className="plp-hero-dashboard"><AdminDashboardMock /></div></section>
    <section className="plp-intro" id="features"><span className="plp-kicker">Why choose Pirnav CMS?</span><h2>One connected view of your institution.</h2><p>Replace disconnected spreadsheets and tools with an operating layer that brings academic, administrative and financial workflows together.</p><div className="plp-feature-grid">{[['Centralized management','A single source of truth across your institution.'],['Role-based access','Give every user the right tools and visibility.'],['Academic intelligence','Make everyday academic operations easier to run.'],['Scalable operations','Start with one college and grow with confidence.']].map(([title,body]) => <article key={title} role="button" tabIndex="0" onClick={openModules} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openModules() } }}><h3>{title}</h3><p>{body}</p><FiArrowRight aria-hidden="true" /></article>)}</div></section>
    <LandingProductSections onRequestDemo={() => setDemoOpen(true)} />
    <section id="contact" className="plp-contact"><span className="plp-kicker">Request a software demo</span><h2>See Pirnav CMS in your institution.</h2><button className="plp-primary" onClick={() => setDemoOpen(true)}>Request a Demo <FiArrowRight /></button></section>
    <footer className="plp-footer"><div><Link to="/" className="plp-brand"><PlatformLogo /><span><b>Pirnav CMS</b><small>College Management System</small></span></Link><p>A connected operating platform for modern institutions.</p></div><div><b>Explore</b><a href="#features">Why Pirnav</a><a href="#interactive-modules">Modules</a><a href="#multi-campus">Multi-Campus</a></div><div><b>Get started</b><a href="#solutions">Solutions</a><a href="#contact">Contact</a><Link to="/login">Login</Link></div><small className="plp-copyright">© {new Date().getFullYear()} Pirnav.</small></footer>
    {demoOpen && <RequestDemo onClose={() => setDemoOpen(false)} />}
  </main>
}
