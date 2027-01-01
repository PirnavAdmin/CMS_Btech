import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, BedDouble, Building2, CalendarCheck, CheckCircle2, ChevronRight,
  ClipboardCheck, DoorOpen, Download, Edit3, Eye, IndianRupee, Plus,
  RefreshCw, Search, ShieldCheck, Users, UtensilsCrossed, Wrench,
} from 'lucide-react'
import ViewDialog from '../../../components/ViewDialog.jsx'
import { exportCsv, formatDate, formatINR, makeId } from './hostelDemoStore.js'

const toneForStatus = s => {
  const k = String(s || '').toLowerCase()
  if (['active', 'occupied', 'available', 'paid', 'approved', 'returned', 'resolved', 'present', 'checked out'].includes(k)) {
    return k === 'occupied' ? 'info' : 'good'
  }
  if (['pending', 'partial', 'on outpass', 'outpass', 'assigned', 'in progress', 'maintenance', 'inside', 'out', 'high'].includes(k)) return 'warn'
  if (['overdue', 'rejected', 'absent', 'urgent', 'inactive'].includes(k)) return 'bad'
  return ''
}

export function StatusPill({ children, tone }) {
  const resolved = tone || toneForStatus(children)
  return <span className={`hm-pill${resolved ? ` hm-pill--${resolved}` : ''}`}>{children || '—'}</span>
}

export function PageHead({ eyebrow = 'HOSTEL MANAGEMENT', title, subtitle, actions }) {
  return (
    <header className="hm-head">
      <div className="hm-head__copy">
        <p className="hm-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="hm-head__actions">
        <span className="hm-demo-pill">Demo Preview · Static Data</span>
        {actions}
      </div>
    </header>
  )
}

export function KpiCard({ label, value, sub, icon: Icon, tone = 'blue' }) {
  return (
    <article className="hm-kpi">
      <div className="hm-kpi__top">
        <span className="hm-kpi__label">{label}</span>
        <span className={`hm-kpi__icon hm-kpi__icon--${tone}`} aria-hidden="true">
          <Icon size={17} />
        </span>
      </div>
      <strong className="hm-kpi__val">{value}</strong>
      {sub && <small className="hm-kpi__sub">{sub}</small>}
    </article>
  )
}

export function HostelDashboard({ data, identity, onResetDemo, toast }) {
  const stats = useMemo(() => {
    const allBeds = data.rooms.flatMap(r => r.beds)
    const occupied = allBeds.filter(b => b.status === 'Occupied').length
    const available = allBeds.filter(b => b.status === 'Available').length
    const maintBeds = allBeds.filter(b => b.status === 'Maintenance').length
    const totalBilled = data.fees.reduce((s, f) => s + Number(f.total || 0), 0)
    const totalPaid = data.fees.reduce((s, f) => s + Number(f.paid || 0), 0)
    const pendingAlloc = data.allocations.filter(a => a.status === 'Pending').length
    const pendingOutpass = data.outpasses.filter(o => o.status === 'Pending').length
    const activeOut = data.outpasses.filter(o => o.status === 'Out' || o.status === 'Overdue').length
    const overdueOut = data.outpasses.filter(o => o.status === 'Overdue').length
    const openComplaints = data.complaints.filter(c => c.status !== 'Resolved').length
    const urgentComplaints = data.complaints.filter(c => c.status !== 'Resolved' && (c.priority === 'Urgent' || c.priority === 'High')).length
    const visitorsInside = data.visitors.filter(v => v.status === 'Inside').length
    return {
      totalBeds: allBeds.length, occupied, available, maintBeds,
      occPct: allBeds.length ? Math.round((occupied / allBeds.length) * 100) : 0,
      totalBilled, totalPaid, totalDue: Math.max(0, totalBilled - totalPaid),
      paidPct: totalBilled ? Math.round((totalPaid / totalBilled) * 100) : 0,
      pendingAlloc, pendingOutpass, activeOut, overdueOut,
      openComplaints, urgentComplaints, visitorsInside,
    }
  }, [data])

  const blockStats = useMemo(() => data.blocks.map(b => {
    const bRooms = data.rooms.filter(r => r.blockId === b.id)
    const beds = bRooms.flatMap(r => r.beds)
    const occ = beds.filter(bed => bed.status === 'Occupied').length
    return { ...b, bedTotal: beds.length, bedOcc: occ, pct: beds.length ? Math.round((occ / beds.length) * 100) : 0 }
  }), [data])

  const displayName = identity?.name?.trim() || 'Chief Warden'
  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())

  const quickActions = [
    ['Allocate Room', 'Approve pending bed requests', '/staff-portal/hostel-allocations', BedDouble, 'blue'],
    ['Night Roll Call', 'Mark today’s attendance', '/staff-portal/hostel-attendance', ClipboardCheck, 'green'],
    ['Outpass & Gate', `${stats.pendingOutpass} pending · ${stats.activeOut} out`, '/staff-portal/hostel-outpasses', DoorOpen, 'amber'],
    ['Log Visitor', `${stats.visitorsInside} currently inside`, '/staff-portal/hostel-visitors', ShieldCheck, 'teal'],
    ['Mess Menu', 'Plan meals & rebates', '/staff-portal/hostel-mess', UtensilsCrossed, 'purple'],
    ['Complaints', `${stats.openComplaints} open tickets`, '/staff-portal/hostel-complaints', Wrench, 'rose'],
  ]

  const pendingQueue = [
    ...data.allocations.filter(a => a.status === 'Pending').slice(0, 2).map(a => ({
      id: a.id, title: `${a.studentName} · ${a.requestType}`, sub: `${a.preferredType} · Submitted ${formatDate(a.submittedOn)}`,
      badge: 'Allocation', tone: 'info', to: '/staff-portal/hostel-allocations',
    })),
    ...data.outpasses.filter(o => o.status === 'Pending' || o.status === 'Overdue').slice(0, 3).map(o => ({
      id: o.id, title: `${o.studentName} · ${o.type}`, sub: `${o.roomNo} → ${o.destination}`,
      badge: o.status, tone: o.status === 'Overdue' ? 'bad' : 'warn', to: '/staff-portal/hostel-outpasses',
    })),
    ...data.complaints.filter(c => c.status !== 'Resolved' && (c.priority === 'Urgent' || c.priority === 'High')).slice(0, 2).map(c => ({
      id: c.id, title: `${c.title} (${c.roomNo})`, sub: `${c.category} · Raised ${formatDate(c.raisedOn)}`,
      badge: c.priority, tone: 'bad', to: '/staff-portal/hostel-complaints',
    })),
  ]

  const donutBg = `conic-gradient(#16a34a 0% ${stats.paidPct}%, #f59e0b ${stats.paidPct}% 100%)`

  return (
    <div className="hm-page">
      <section className="hm-hero">
        <div>
          <div className="hm-hero__meta">
            <span className="hm-hero__badge"><Building2 size={13} /> Chief Warden Dashboard</span>
            <span className="hm-hero__badge"><CalendarCheck size={13} /> {dateLabel}</span>
            <span className="hm-hero__badge">Demo Preview · Static Data</span>
          </div>
          <h1>Good day, {displayName}</h1>
          <p>Overseeing {data.blocks.length} hostel blocks, {stats.occupied} of {stats.totalBeds} occupied beds, daily attendance, outpasses, mess operations, maintenance tickets, and hostel fee collections.</p>
          <div className="hm-hero__actions">
            <Link to="/staff-portal/hostel-allocations" className="hm-btn hm-btn--white"><Plus size={14} /> Review Allocations ({stats.pendingAlloc})</Link>
            <Link to="/staff-portal/hostel-attendance" className="hm-btn hm-btn--ghost-light"><ClipboardCheck size={14} /> Take Roll Call</Link>
            <button type="button" className="hm-btn hm-btn--ghost-light" onClick={() => { onResetDemo(); toast('Demo data restored to default seed.', 'good') }}>
              <RefreshCw size={14} /> Reset Demo Data
            </button>
          </div>
        </div>
        <div className="hm-hero__art" aria-hidden="true">
          <Building2 size={58} color="#ffffff" strokeWidth={1.6} />
        </div>
      </section>

      <section className="hm-kpis hm-kpis--6" aria-label="Hostel summary metrics">
        <KpiCard label="Bed Occupancy" value={`${stats.occPct}%`} sub={`${stats.occupied}/${stats.totalBeds} beds filled`} icon={BedDouble} tone="blue" />
        <KpiCard label="Active Residents" value={data.residents.length} sub={`${stats.available} vacant beds ready`} icon={Users} tone="teal" />
        <KpiCard label="Pending Allocations" value={stats.pendingAlloc} sub="Awaiting room assignment" icon={Building2} tone="purple" />
        <KpiCard label="Outpass Activity" value={stats.activeOut} sub={stats.overdueOut ? `${stats.overdueOut} overdue return!` : `${stats.pendingOutpass} pending approval`} icon={DoorOpen} tone="amber" />
        <KpiCard label="Open Complaints" value={stats.openComplaints} sub={`${stats.urgentComplaints} urgent / high priority`} icon={Wrench} tone="rose" />
        <KpiCard label="Fee Collection" value={`${stats.paidPct}%`} sub={`${formatINR(stats.totalDue)} pending dues`} icon={IndianRupee} tone="green" />
      </section>

      <div className="hm-grid-dash">
        <section className="hm-panel">
          <header className="hm-panel__head">
            <div className="hm-panel__title"><Building2 size={16} /><h2>Block-wise Occupancy</h2></div>
            <Link to="/staff-portal/hostel-rooms" className="hm-link">Open Bed Matrix <ChevronRight size={14} /></Link>
          </header>
          <div className="hm-panel__body">
            <div className="hm-occ-list">
              {blockStats.map(b => (
                <div className="hm-occ-item" key={b.id}>
                  <div className="hm-occ-item__top">
                    <strong>{b.name} <small style={{ fontWeight: 500, color: 'var(--text-muted)' }}>· {b.type}</small></strong>
                    <span>{b.bedOcc} / {b.bedTotal} beds ({b.pct}%)</span>
                  </div>
                  <div className="hm-bar" aria-hidden="true"><i style={{ width: `${b.pct}%` }} /></div>
                  <small style={{ color: 'var(--text-muted)', fontSize: 11 }}>Warden: {b.warden} · {b.wardenPhone}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hm-panel">
          <header className="hm-panel__head">
            <div className="hm-panel__title"><IndianRupee size={16} /><h2>Hostel &amp; Mess Fee Health</h2></div>
            <Link to="/staff-portal/hostel-fees" className="hm-link">View Ledger <ChevronRight size={14} /></Link>
          </header>
          <div className="hm-panel__body">
            <div className="hm-donut-wrap">
              <div className="hm-donut" style={{ background: donutBg }}>
                <div className="hm-donut__hole">
                  <strong>{stats.paidPct}%</strong>
                  <small>Collected</small>
                </div>
              </div>
              <div className="hm-legend">
                <div className="hm-legend__row"><span><i className="hm-legend__dot" style={{ background: '#16a34a' }} />Collected</span><strong>{formatINR(stats.totalPaid)}</strong></div>
                <div className="hm-legend__row"><span><i className="hm-legend__dot" style={{ background: '#f59e0b' }} />Pending</span><strong>{formatINR(stats.totalDue)}</strong></div>
                <div className="hm-legend__row" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}><span>Total Billed</span><strong>{formatINR(stats.totalBilled)}</strong></div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="hm-panel">
        <header className="hm-panel__head">
          <div className="hm-panel__title"><CheckCircle2 size={16} /><h2>Quick Actions</h2></div>
        </header>
        <div className="hm-panel__body">
          <div className="hm-quick-grid">
            {quickActions.map(([label, desc, to, Icon, tone]) => (
              <Link key={label} to={to} className="hm-quick-tile">
                <span className={`hm-kpi__icon hm-kpi__icon--${tone}`}><Icon size={17} /></span>
                <span>{label}<small>{desc}</small></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="hm-grid-2">
        <section className="hm-panel">
          <header className="hm-panel__head">
            <div className="hm-panel__title"><AlertTriangle size={16} /><h2>Action Required Queue</h2></div>
            <span className="hm-pill hm-pill--warn">{pendingQueue.length} items</span>
          </header>
          <div className="hm-queue">
            {pendingQueue.map(item => (
              <div className="hm-queue__item" key={item.id}>
                <div><strong>{item.title}</strong><small>{item.sub}</small></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <StatusPill tone={item.tone}>{item.badge}</StatusPill>
                  <Link className="hm-btn hm-btn--sm" to={item.to}>Open</Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="hm-panel">
          <header className="hm-panel__head">
            <div className="hm-panel__title"><ShieldCheck size={16} /><h2>Pinned Hostel Notices</h2></div>
            <Link to="/staff-portal/hostel-notices" className="hm-link">Manage Notices <ChevronRight size={14} /></Link>
          </header>
          <div className="hm-queue">
            {data.notices.slice(0, 4).map(n => (
              <div className="hm-queue__item" key={n.id}>
                <div><strong>{n.title}</strong><small>{n.audience} · {formatDate(n.date)}</small></div>
                <StatusPill tone={n.pinned ? 'info' : ''}>{n.category}</StatusPill>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export function HostelBlocksScreen({ data, updateData, toast }) {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [view, setView] = useState('cards')
  const [modal, setModal] = useState(null)

  const rows = useMemo(() => data.blocks.map(b => {
    const beds = data.rooms.filter(r => r.blockId === b.id).flatMap(r => r.beds)
    const occ = beds.filter(x => x.status === 'Occupied').length
    const avail = beds.filter(x => x.status === 'Available').length
    return { ...b, bedTotal: beds.length, bedOcc: occ, bedAvail: avail, pct: beds.length ? Math.round((occ / beds.length) * 100) : 0 }
  }).filter(b => (!typeFilter || b.type === typeFilter) && (!search.trim() || `${b.name} ${b.code} ${b.warden}`.toLowerCase().includes(search.toLowerCase()))), [data, search, typeFilter])

  const saveBlock = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const payload = {
      code: String(fd.get('code') || '').trim().toUpperCase(),
      name: String(fd.get('name') || '').trim(),
      type: String(fd.get('type')),
      floors: Number(fd.get('floors') || 1),
      warden: String(fd.get('warden') || '').trim(),
      wardenPhone: String(fd.get('wardenPhone') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      monthlyRent: Number(fd.get('monthlyRent') || 0),
      messFee: Number(fd.get('messFee') || 0),
      status: String(fd.get('status') || 'Active'),
      facilities: String(fd.get('facilities') || '').split(',').map(x => x.trim()).filter(Boolean),
      notes: String(fd.get('notes') || '').trim(),
    }
    if (modal.row) {
      updateData(d => ({ ...d, blocks: d.blocks.map(b => b.id === modal.row.id ? { ...b, ...payload } : b) }))
      toast(`Updated ${payload.name}.`, 'good')
    } else {
      const id = makeId('BLK', data.blocks)
      updateData(d => ({ ...d, blocks: [...d.blocks, { id, totalRooms: 0, established: String(new Date().getFullYear()), ...payload }] }))
      toast(`Added ${payload.name}.`, 'good')
    }
    setModal(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="HOSTELS & ROOMS"
        title="Hostel Blocks"
        subtitle="Configure boys & girls hostel buildings, wardens, monthly tariffs, and campus facilities."
        actions={<>
          <button type="button" className="hm-btn" onClick={() => exportCsv('hostel-blocks.csv', [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Block Name' }, { key: 'type', label: 'Type' }, { key: 'warden', label: 'Warden' }, { key: 'floors', label: 'Floors' }, { key: 'monthlyRent', label: 'Monthly Rent' }, { key: 'status', label: 'Status' }], rows)}><Download size={14} /> Export CSV</button>
          <button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal({ mode: 'form', row: null })}><Plus size={14} /> Add Block</button>
        </>}
      />

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar" style={{ flex: 1 }}>
            <label className="hm-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search block, code or warden..." /></label>
            <select className="hm-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              <option>Boys Hostel</option>
              <option>Girls Hostel</option>
            </select>
          </div>
          <div className="hm-tabs" style={{ padding: 3 }}>
            <button type="button" className={`hm-tab${view === 'cards' ? ' is-active' : ''}`} style={{ minHeight: 30, padding: '4px 10px' }} onClick={() => setView('cards')}>Cards</button>
            <button type="button" className={`hm-tab${view === 'table' ? ' is-active' : ''}`} style={{ minHeight: 30, padding: '4px 10px' }} onClick={() => setView('table')}>Table</button>
          </div>
        </div>

        {view === 'cards' ? (
          <div className="hm-panel__body">
            <div className="hm-grid-2">
              {rows.map(b => (
                <article className={`hm-block-card${b.type === 'Girls Hostel' ? ' hm-block-card--girls' : ''}`} key={b.id}>
                  <div className="hm-block-card__top">
                    <div>
                      <span className="hm-code">{b.code} · {b.type}</span>
                      <h3>{b.name}</h3>
                    </div>
                    <StatusPill>{b.status}</StatusPill>
                  </div>
                  <div className="hm-block-meta">
                    <div><span>Warden</span><strong>{b.warden}</strong></div>
                    <div><span>Contact</span><strong>{b.wardenPhone}</strong></div>
                    <div><span>Monthly Rent / Mess</span><strong>{formatINR(b.monthlyRent)} / {formatINR(b.messFee)}</strong></div>
                    <div><span>Floors / Est.</span><strong>{b.floors} floors · {b.established}</strong></div>
                  </div>
                  <div className="hm-occ-item">
                    <div className="hm-occ-item__top"><strong>Live Bed Occupancy</strong><span>{b.bedOcc}/{b.bedTotal} occupied · {b.bedAvail} vacant ({b.pct}%)</span></div>
                    <div className="hm-bar"><i style={{ width: `${b.pct}%` }} /></div>
                  </div>
                  <div className="hm-chip-row">{(b.facilities || []).map(f => <span className="hm-chip" key={f}>{f}</span>)}</div>
                  <div className="hm-row-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="hm-btn hm-btn--sm" onClick={() => setModal({ mode: 'view', row: b })}><Eye size={13} /> View</button>
                    <button type="button" className="hm-btn hm-btn--sm" onClick={() => setModal({ mode: 'form', row: b })}><Edit3 size={13} /> Edit</button>
                    <Link className="hm-btn hm-btn--sm hm-btn--primary" to="/staff-portal/hostel-rooms"><BedDouble size={13} /> Rooms</Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table">
              <thead><tr><th>Code</th><th>Block</th><th>Type</th><th>Warden</th><th className="is-num">Floors</th><th className="is-num">Rent / mo</th><th className="is-num">Occupancy</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
              <tbody>
                {rows.map(b => (
                  <tr key={b.id}>
                    <td><span className="hm-code">{b.code}</span></td>
                    <td><div className="hm-cell-stack"><strong>{b.name}</strong><small>{b.email}</small></div></td>
                    <td>{b.type}</td>
                    <td><div className="hm-cell-stack"><strong>{b.warden}</strong><small>{b.wardenPhone}</small></div></td>
                    <td className="is-num">{b.floors}</td>
                    <td className="is-num">{formatINR(b.monthlyRent)}</td>
                    <td className="is-num">{b.bedOcc}/{b.bedTotal} ({b.pct}%)</td>
                    <td className="is-center"><StatusPill>{b.status}</StatusPill></td>
                    <td className="is-actions"><div className="hm-row-actions">
                      <button type="button" className="hm-icon-btn" title="View" onClick={() => setModal({ mode: 'view', row: b })}><Eye size={14} /></button>
                      <button type="button" className="hm-icon-btn" title="Edit" onClick={() => setModal({ mode: 'form', row: b })}><Edit3 size={14} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.mode === 'view' && (
        <ViewDialog title={modal.row.name} subtitle={`${modal.row.code} · ${modal.row.type}`} icon={Building2} onClose={() => setModal(null)} showExport={false}
          footerContent={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal(null)}>Close</button>}>
          <dl className="hm-detail-grid">
            <div><dt>Warden</dt><dd>{modal.row.warden}</dd></div>
            <div><dt>Phone</dt><dd>{modal.row.wardenPhone}</dd></div>
            <div><dt>Email</dt><dd>{modal.row.email || '—'}</dd></div>
            <div><dt>Floors</dt><dd>{modal.row.floors}</dd></div>
            <div><dt>Monthly Rent</dt><dd>{formatINR(modal.row.monthlyRent)}</dd></div>
            <div><dt>Monthly Mess Fee</dt><dd>{formatINR(modal.row.messFee)}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>Facilities</dt><dd>{(modal.row.facilities || []).join(', ') || '—'}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>Notes</dt><dd>{modal.row.notes || '—'}</dd></div>
          </dl>
        </ViewDialog>
      )}

      {modal?.mode === 'form' && (
        <ViewDialog title={modal.row ? `Edit ${modal.row.name}` : 'Add Hostel Block'} icon={Building2} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-block-form" className="hm-btn hm-btn--primary">Save Block</button></>}>
          <form id="hm-block-form" className="hm-form-grid" onSubmit={saveBlock}>
            <label className="hm-field">Block Code *<input name="code" required defaultValue={modal.row?.code || ''} placeholder="e.g. NBP" /></label>
            <label className="hm-field">Block Name *<input name="name" required defaultValue={modal.row?.name || ''} placeholder="e.g. Ramanujan Block E" /></label>
            <label className="hm-field">Type<select name="type" defaultValue={modal.row?.type || 'Boys Hostel'}><option>Boys Hostel</option><option>Girls Hostel</option></select></label>
            <label className="hm-field">Floors<input name="floors" type="number" min="1" max="15" defaultValue={modal.row?.floors || 4} /></label>
            <label className="hm-field">Warden Name *<input name="warden" required defaultValue={modal.row?.warden || ''} /></label>
            <label className="hm-field">Warden Phone<input name="wardenPhone" defaultValue={modal.row?.wardenPhone || ''} /></label>
            <label className="hm-field">Monthly Rent (₹)<input name="monthlyRent" type="number" min="0" defaultValue={modal.row?.monthlyRent || 4800} /></label>
            <label className="hm-field">Monthly Mess Fee (₹)<input name="messFee" type="number" min="0" defaultValue={modal.row?.messFee || 3800} /></label>
            <label className="hm-field">Status<select name="status" defaultValue={modal.row?.status || 'Active'}><option>Active</option><option>Maintenance</option><option>Inactive</option></select></label>
            <label className="hm-field">Email<input name="email" type="email" defaultValue={modal.row?.email || ''} /></label>
            <label className="hm-field is-full">Facilities (comma-separated)<input name="facilities" defaultValue={(modal.row?.facilities || ['Wi-Fi', 'RO Water', 'CCTV']).join(', ')} /></label>
            <label className="hm-field is-full">Notes<textarea name="notes" defaultValue={modal.row?.notes || ''} /></label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelRoomsScreen({ data, updateData, toast }) {
  const [blockFilter, setBlockFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState('matrix')
  const [modal, setModal] = useState(null)

  const residentMap = useMemo(() => new Map(data.residents.map(r => [r.id, r])), [data.residents])
  const blockMap = useMemo(() => new Map(data.blocks.map(b => [b.id, b])), [data.blocks])

  const filtered = useMemo(() => data.rooms.filter(r => {
    if (blockFilter && r.blockId !== blockFilter) return false
    if (statusFilter === 'Vacant' && !r.beds.some(b => b.status === 'Available')) return false
    if (statusFilter === 'Full' && r.beds.some(b => b.status !== 'Occupied')) return false
    if (statusFilter === 'Maintenance' && r.status !== 'Maintenance' && !r.beds.some(b => b.status === 'Maintenance')) return false
    if (search.trim() && !`${r.number} ${r.roomType} ${r.acType} ${blockMap.get(r.blockId)?.name || ''}`.toLowerCase().includes(search.toLowerCase())) return false
    return true
  }), [data.rooms, blockFilter, statusFilter, search, blockMap])

  const toggleBedMaintenance = (roomId, bed) => {
    if (bed.status === 'Occupied') {
      const student = residentMap.get(bed.studentId)
      setModal({ mode: 'bed', room: data.rooms.find(r => r.id === roomId), bed, student })
      return
    }
    const next = bed.status === 'Maintenance' ? 'Available' : 'Maintenance'
    updateData(d => ({
      ...d,
      rooms: d.rooms.map(r => r.id === roomId ? { ...r, beds: r.beds.map(b => b.id === bed.id ? { ...b, status: next } : b) } : r),
    }))
    toast(`${bed.id} marked as ${next}.`, 'good')
  }

  const addRoom = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const blockId = String(fd.get('blockId'))
    const number = String(fd.get('number') || '').trim().toUpperCase()
    const roomType = String(fd.get('roomType'))
    const count = { Single: 1, Double: 2, Triple: 3, Quad: 4 }[roomType] || 2
    const beds = Array.from({ length: count }, (_, i) => ({ id: `${number}-B${i + 1}`, label: `Bed ${i + 1}`, status: 'Available', studentId: null }))
    updateData(d => ({
      ...d,
      rooms: [...d.rooms, { id: `RM-${number}`, blockId, number, floor: Number(fd.get('floor') || 1), roomType, acType: String(fd.get('acType')), fee: Number(fd.get('fee') || 4800), status: 'Active', beds }],
    }))
    toast(`Room ${number} created with ${count} available beds.`, 'good')
    setModal(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="HOSTELS & ROOMS"
        title="Rooms & Bed Matrix"
        subtitle="Visual bed-level availability across every block. Click any vacant or maintenance bed to toggle status, or click an occupied bed to view the resident."
        actions={<>
          <button type="button" className="hm-btn" onClick={() => exportCsv('hostel-rooms.csv', [{ key: 'number', label: 'Room' }, { key: 'block', label: 'Block', value: r => blockMap.get(r.blockId)?.name || r.blockId }, { key: 'floor', label: 'Floor' }, { key: 'roomType', label: 'Type' }, { key: 'acType', label: 'AC' }, { key: 'fee', label: 'Fee' }, { key: 'occ', label: 'Occupied', value: r => `${r.beds.filter(b => b.status === 'Occupied').length}/${r.beds.length}` }], filtered)}><Download size={14} /> Export CSV</button>
          <button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal({ mode: 'add' })}><Plus size={14} /> Add Room</button>
        </>}
      />

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar" style={{ flex: 1 }}>
            <label className="hm-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search room number or type..." /></label>
            <select className="hm-select" value={blockFilter} onChange={e => setBlockFilter(e.target.value)}>
              <option value="">All blocks</option>
              {data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select className="hm-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All availability</option>
              <option value="Vacant">Has vacant bed</option>
              <option value="Full">Fully occupied</option>
              <option value="Maintenance">Maintenance</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--text-secondary)' }}>
              <span><i className="hm-legend__dot" style={{ background: '#2563eb' }} />Occupied</span>
              <span><i className="hm-legend__dot" style={{ background: '#16a34a' }} />Available</span>
              <span><i className="hm-legend__dot" style={{ background: '#d97706' }} />Maint.</span>
            </div>
            <div className="hm-tabs" style={{ padding: 3 }}>
              <button type="button" className={`hm-tab${view === 'matrix' ? ' is-active' : ''}`} style={{ minHeight: 30, padding: '4px 10px' }} onClick={() => setView('matrix')}>Bed Matrix</button>
              <button type="button" className={`hm-tab${view === 'table' ? ' is-active' : ''}`} style={{ minHeight: 30, padding: '4px 10px' }} onClick={() => setView('table')}>Table</button>
            </div>
          </div>
        </div>

        {view === 'matrix' ? (
          <div className="hm-panel__body">
            <div className="hm-room-grid">
              {filtered.map(room => (
                <article className="hm-room-card" key={room.id}>
                  <div className="hm-room-card__head">
                    <div>
                      <span className="hm-code">{blockMap.get(room.blockId)?.code} · Floor {room.floor}</span>
                      <h3>Room {room.number}</h3>
                      <small style={{ color: 'var(--text-muted)', fontSize: 11 }}>{room.roomType} · {room.acType} · {formatINR(room.fee)}/mo</small>
                    </div>
                    <StatusPill>{room.status === 'Maintenance' ? 'Maintenance' : room.beds.every(b => b.status === 'Occupied') ? 'Occupied' : 'Available'}</StatusPill>
                  </div>
                  <div className="hm-bed-grid">
                    {room.beds.map(bed => {
                      const st = residentMap.get(bed.studentId)
                      return (
                        <button type="button" key={bed.id} className={`hm-bed hm-bed--${bed.status.toLowerCase()}`} onClick={() => toggleBedMaintenance(room.id, bed)}>
                          <strong>{bed.label}</strong>
                          <span>{bed.status === 'Occupied' ? (st?.name || 'Resident') : bed.status}</span>
                        </button>
                      )
                    })}
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table">
              <thead><tr><th>Room</th><th>Block</th><th className="is-num">Floor</th><th>Sharing</th><th>AC</th><th className="is-num">Fee / mo</th><th className="is-num">Occupied</th><th className="is-center">Status</th></tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td><span className="hm-code">{r.number}</span></td>
                    <td>{blockMap.get(r.blockId)?.name}</td>
                    <td className="is-num">{r.floor}</td>
                    <td>{r.roomType}</td>
                    <td>{r.acType}</td>
                    <td className="is-num">{formatINR(r.fee)}</td>
                    <td className="is-num">{r.beds.filter(b => b.status === 'Occupied').length} / {r.beds.length}</td>
                    <td className="is-center"><StatusPill>{r.status}</StatusPill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.mode === 'bed' && (
        <ViewDialog title={`${modal.room.number} · ${modal.bed.label}`} subtitle="Occupied Bed Details" icon={BedDouble} onClose={() => setModal(null)} showExport={false}
          footerContent={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal(null)}>Close</button>}>
          <dl className="hm-detail-grid">
            <div><dt>Student</dt><dd>{modal.student?.name || '—'}</dd></div>
            <div><dt>Roll No</dt><dd>{modal.student?.rollNo || '—'}</dd></div>
            <div><dt>Branch &amp; Year</dt><dd>{modal.student ? `${modal.student.branch} · ${modal.student.year}` : '—'}</dd></div>
            <div><dt>Phone</dt><dd>{modal.student?.phone || '—'}</dd></div>
            <div><dt>Guardian</dt><dd>{modal.student?.guardian || '—'}</dd></div>
            <div><dt>Fee Status</dt><dd>{modal.student ? <StatusPill>{modal.student.feeStatus}</StatusPill> : '—'}</dd></div>
          </dl>
        </ViewDialog>
      )}

      {modal?.mode === 'add' && (
        <ViewDialog title="Add New Room" icon={BedDouble} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-room-form" className="hm-btn hm-btn--primary">Create Room</button></>}>
          <form id="hm-room-form" className="hm-form-grid" onSubmit={addRoom}>
            <label className="hm-field">Hostel Block<select name="blockId" required>{data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="hm-field">Room Number *<input name="number" required placeholder="e.g. A-305" /></label>
            <label className="hm-field">Floor<input name="floor" type="number" min="0" max="15" defaultValue="1" /></label>
            <label className="hm-field">Room Type<select name="roomType" defaultValue="Double"><option>Single</option><option>Double</option><option>Triple</option><option>Quad</option></select></label>
            <label className="hm-field">AC / Non-AC<select name="acType" defaultValue="Non-AC"><option>Non-AC</option><option>AC</option></select></label>
            <label className="hm-field">Monthly Rent (₹)<input name="fee" type="number" min="0" defaultValue="4800" /></label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}
