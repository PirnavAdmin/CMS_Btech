import { Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useOptionalAcademic } from '../../context/AcademicContext.jsx'
import './CanteenAdminScreen.css'

const sections = [
  ['dashboard', 'Dashboard', 'Canteen overview and operational status.'],
  ['menu', 'Menu Management', 'Manage food items, prices and availability.'],
  ['orders', 'Order Management', 'Review and process canteen orders.'],
  ['inventory', 'Inventory Management', 'Track ingredients, stock levels and suppliers.'],
  ['outlets', 'Outlet Management', 'Manage canteen outlets and assigned campuses.'],
  ['categories', 'Categories', 'Organize menu items into categories.'],
  ['reports', 'Reports & Analytics', 'Review sales and canteen activity reports.'],
  ['feedback', 'Feedback', 'Review customer feedback and ratings.'],
  ['wallets', 'Wallet Management', 'Manage wallet transactions and balances.'],
  ['settings', 'Settings', 'Configure canteen operating preferences.'],
]
const endpoints = { dashboard: '/canteen-dashboard/summary', menu: '/canteen-menu', orders: '/canteen-orders', inventory: '/canteen-inventory/items', outlets: '/canteen-outlets', categories: '/canteen-categories', reports: '/canteen-reports/sales', feedback: '/canteen-feedback', wallets: '/canteen-wallets', settings: '/canteen-settings' }

export default function CanteenAdminScreen() {
  const { pathname } = useLocation()
  const { selectedCollegeId, selectedCampusId } = useOptionalAcademic() || {}
  const [state, setState] = useState({ loading: false, rows: [], error: '' })
  const activeSlug = pathname.split('/').filter(Boolean).pop() || 'dashboard'
  const active = sections.find(([slug]) => slug === activeSlug) || sections[0]
  useEffect(() => {
    const endpoint = endpoints[active[0]]
    if (!endpoint) return
    const controller = new AbortController()
    const query = new URLSearchParams()
    if (selectedCollegeId) query.set('collegeId', selectedCollegeId)
    if (selectedCampusId) query.set('campusId', selectedCampusId)
    setState({ loading: true, rows: [], error: '' })
    fetch(`/api/v1${endpoint}${query.size ? `?${query}` : ''}`, { signal: controller.signal, credentials: 'include' })
      .then(async response => { if (!response.ok) throw new Error(`Canteen API returned ${response.status}`); return response.json() })
      .then(payload => { const rows = Array.isArray(payload) ? payload : payload?.items || payload?.data || [payload]; setState({ loading: false, rows: rows.filter(Boolean), error: '' }) })
      .catch(error => { if (error.name !== 'AbortError') setState({ loading: false, rows: [], error: error.message }) })
    return () => controller.abort()
  }, [active[0], selectedCollegeId, selectedCampusId])
  return (
    <section className="canteen-admin-screen">
      <div className="canteen-admin-screen__hero">
        <div>
          <p className="canteen-admin-screen__eyebrow">Campus Operations</p>
          <h1>Campus Canteen</h1>
          <p>{active[1]} · Use the selected college and campus context from the admin shell.</p>
        </div>
        <Link className="canteen-admin-screen__primary" to="/admin-dashboard/canteen/menu">Manage Menu</Link>
      </div>
      <div className="canteen-admin-screen__grid">
        {sections.map(([slug, title, description]) => (
          <Link key={slug} to={`/admin-dashboard/canteen/${slug}`} className={`canteen-admin-screen__card${slug === activeSlug ? ' is-active' : ''}`}>
            <h2>{title}</h2>
            <p>{description}</p>
            <span>Open section →</span>
          </Link>
        ))}
      </div>
      <div className="canteen-admin-screen__data">
        <h2>{active[1]} data</h2>
        {state.loading && <p>Loading from the Canteen API…</p>}
        {!state.loading && state.error && <p className="canteen-admin-screen__error">{state.error}. No dummy data is being shown.</p>}
        {!state.loading && !state.error && !state.rows.length && <p>No records returned for the selected college/campus.</p>}
        {!state.loading && !state.error && state.rows.length > 0 && <pre>{JSON.stringify(state.rows, null, 2)}</pre>}
      </div>
    </section>
  )
}
