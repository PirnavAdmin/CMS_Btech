import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiBarChart2, FiBookOpen, FiCheck, FiCreditCard, FiHeadphones, FiLock, FiMenu, FiPlay, FiUsers, FiX } from 'react-icons/fi'
import PlatformLogo from '../components/PlatformLogo.jsx'
import ThemeToggle from '../components/ThemeToggle'
import RequestDemo from '../components/RequestDemo'
import LandingShowcase from './LandingShowcase.jsx'
import LandingProductSections from './LandingProductSections.jsx'
import { publicLandingApi } from '../api/apiEndpoints.js'
import './PublicLandingPage.css'
import './PublicLandingLogo.css'
import './PublicLandingProjectTheme.css'
import './LandingProductSections.css'
import './AdminDashboardPreview.css'
import './DashboardPreviewMount.css'
import './PublicLandingConversion.css'

const navItems = [['home','Home'],['features','Why Pirnav'],['interactive-modules','Modules'],['solutions','Solutions'],['multi-campus','Multi-Campus'],['tour','Product Tour'],['pricing','Pricing'],['contact','Contact']]
export default function PublicLandingPage() {
  const [menu, setMenu] = useState(false); const [demoOpen, setDemoOpen] = useState(false); const [landing, setLanding] = useState(null)
  useEffect(() => { document.title = 'Pirnav CMS | College Management System'; let active = true; publicLandingApi.get().then(data => { if (active && data) setLanding(data) }).catch(() => {}); return () => { active = false } }, [])
  const openModules = () => document.getElementById('interactive-modules')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return <main className="plp" data-landing-api={landing ? 'connected' : 'fallback'}>
    <header className="plp-nav"><Link to="/" className="plp-brand"><PlatformLogo /><span><b>Pirnav CMS</b><small>College Management System</small></span></Link><nav className={menu ? 'is-open' : ''}>{navItems.map(([id,label]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>{label}</a>)}</nav><div className="plp-nav-actions"><ThemeToggle /><Link to="/login" className="plp-login">Login</Link><button className="plp-demo-button" onClick={() => setDemoOpen(true)}>Request Demo <FiArrowRight /></button><button className="plp-menu" aria-label="Toggle menu" onClick={() => setMenu(v => !v)}>{menu ? <FiX /> : <FiMenu />}</button></div></header>
    <section className="plp-hero" id="home"><div className="plp-hero-copy"><span className="plp-kicker">A complete college management solution</span><h1>Pirnav CMS<br /><em>College management</em><br />made simple.</h1><p>One connected platform for student services, faculty, academics, examinations, finance and campus operations.</p><div className="plp-actions"><button className="plp-primary" onClick={() => setDemoOpen(true)}>Request a Demo <FiArrowRight /></button><a className="plp-secondary" href="#tour"><span className="plp-play"><FiPlay /></span> Watch product tour</a></div><div className="plp-proof"><span><FiCheck /> Role-based access</span><span><FiCheck /> Connected workflows</span><span><FiCheck /> Ready to scale</span></div></div><LandingShowcase /></section>
    <section className="plp-value-strip" aria-label="Pirnav CMS benefits">{[[FiLock,'Secure & reliable','Your data, role and access'],[FiCheck,'Easy management','Simplify complex tasks'],[FiBarChart2,'Insightful analytics','Make data driven decisions'],[FiHeadphones,'Dedicated support','We’re here to help']].map(([Icon,title,body])=><article key={title}><span><Icon /></span><div><b>{title}</b><small>{body}</small></div></article>)}</section>
    <section className="plp-overview" aria-labelledby="plp-overview-heading"><div className="plp-overview-copy"><span className="plp-kicker">Your campus, connected</span><h2 id="plp-overview-heading">A smarter way to manage your college.</h2><p>Bring the teams and everyday workflows that keep your institution moving into one clear workspace.</p><a href="#interactive-modules">Explore all modules <FiArrowRight /></a></div><div className="plp-overview-grid">{[[FiUsers,'Student management','Student'],[FiBookOpen,'Faculty management','Faculty'],[FiCheck,'Admissions & inquiries','Student'],[FiCreditCard,'Finance & payroll','Finance'],[FiBookOpen,'Library management','Campus'],[FiBarChart2,'Reports & analytics','Administration']].map(([Icon,title,category])=><a key={title} href={`#interactive-modules`} aria-label={`Explore ${title}`}><span><Icon /></span><b>{title}</b><small>{category}</small></a>)}</div><aside className="plp-overview-cta"><span className="plp-kicker">Personalized walkthrough</span><h3>See Pirnav CMS in action.</h3><p>Explore the workflows most relevant to your institution with our team.</p><button className="plp-primary" onClick={() => setDemoOpen(true)}>Request a demo <FiArrowRight /></button></aside></section>
    <section className="plp-intro" id="features"><span className="plp-kicker">Why choose Pirnav CMS?</span><h2>One connected view of your institution.</h2><p>Replace disconnected spreadsheets and tools with an operating layer that brings academic, administrative and financial workflows together.</p><div className="plp-feature-grid">{[['Centralized management','A single source of truth across your institution.'],['Role-based access','Give every user the right tools and visibility.'],['Academic intelligence','Make everyday academic operations easier to run.'],['Scalable operations','Start with one college and grow with confidence.']].map(([title,body]) => <article key={title} role="button" tabIndex="0" onClick={openModules} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openModules() } }}><h3>{title}</h3><p>{body}</p></article>)}</div></section>
    <LandingProductSections onRequestDemo={() => setDemoOpen(true)} />
    <section id="contact" className="plp-contact"><span className="plp-kicker">Request a software demo</span><h2>See Pirnav CMS in your institution.</h2><button className="plp-primary" onClick={() => setDemoOpen(true)}>Request a Demo <FiArrowRight /></button></section>
    <footer className="plp-footer">
      <div className="plp-footer-main">
        <div className="plp-footer-brand"><Link to="/" className="plp-brand"><PlatformLogo /><span><b>Pirnav CMS</b><small>College Management System</small></span></Link><p>A connected operating platform for modern institutions, helping campus teams work with greater clarity.</p><span className="plp-footer-tagline"><FiCheck /> Built for connected campuses</span></div>
        <nav className="plp-footer-links" aria-label="Explore Pirnav"><b><FiArrowRight /> Explore</b><a href="#features">Why Pirnav</a><a href="#interactive-modules">Modules</a><a href="#multi-campus">Multi-Campus</a></nav>
        <nav className="plp-footer-links" aria-label="Get started"><b><FiArrowRight /> Get started</b><a href="#solutions">Solutions</a><a href="#tour">Product tour</a><a href="#contact">Contact</a><Link to="/login">Login</Link></nav>
        <div className="plp-footer-cta"><span className="plp-kicker">See Pirnav in action</span><h3>See how Pirnav fits your institution.</h3><p>Get a guided walkthrough based on your team’s needs.</p><button type="button" className="plp-primary" onClick={() => setDemoOpen(true)}>Request a demo <FiArrowRight /></button></div>
      </div>
      <div className="plp-footer-bottom"><small>© {new Date().getFullYear()} Pirnav CMS. All rights reserved.</small><a href="#home">Back to top ↑</a></div>
    </footer>
    {demoOpen && <RequestDemo onClose={() => setDemoOpen(false)} />}
  </main>
}
