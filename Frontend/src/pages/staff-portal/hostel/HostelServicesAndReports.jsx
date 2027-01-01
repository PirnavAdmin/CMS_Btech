import { useMemo, useState } from 'react'
import {
  BarChart3, BellRing, Check, CheckCircle2, Download, Edit3, Eye, IndianRupee,
  Pin, Plus, Printer, RefreshCw, Search, Trash2, UtensilsCrossed, Wrench, X,
} from 'lucide-react'
import ViewDialog from '../../../components/ViewDialog.jsx'
import { exportCsv, formatDate, formatINR, makeId, todayIso } from './hostelDemoStore.js'
import { KpiCard, PageHead, StatusPill } from './HostelDashboardAndInfra.jsx'

export function HostelMessScreen({ data, updateData, toast }) {
  const [tab, setTab] = useState('menu')
  const [editing, setEditing] = useState(null)

  const planCounts = useMemo(() => data.residents.reduce((acc, r) => {
    acc[r.messPlan] = (acc[r.messPlan] || 0) + 1
    return acc
  }, {}), [data.residents])

  const saveMeal = e => {
    e.preventDefault()
    const value = String(new FormData(e.target).get('items') || '').trim()
    updateData(d => ({
      ...d,
      messMenu: d.messMenu.map(row => row.day === editing.day ? { ...row, [editing.slot]: value } : row),
    }))
    toast(`Updated ${editing.day} ${editing.slot}.`, 'good')
    setEditing(null)
  }

  const decideRebate = (id, status) => {
    updateData(d => ({ ...d, messRebates: d.messRebates.map(r => r.id === id ? { ...r, status } : r) }))
    toast(`Mess rebate ${id} marked ${status}.`, status === 'Approved' ? 'good' : 'warn')
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="MESS & FACILITIES"
        title="Mess Management"
        subtitle="Manage the weekly hostel dining menu, daily veg/non-veg headcount, and student mess rebate claims."
        actions={<button type="button" className="hm-btn" onClick={() => exportCsv('weekly-mess-menu.csv', [{ key: 'day', label: 'Day' }, { key: 'breakfast', label: 'Breakfast' }, { key: 'lunch', label: 'Lunch' }, { key: 'snacks', label: 'Snacks' }, { key: 'dinner', label: 'Dinner' }], data.messMenu)}><Download size={14} /> Export Menu CSV</button>}
      />

      <div className="hm-kpis">
        <KpiCard label="Total Mess Members" value={data.residents.length} sub="Active meal subscriptions" icon={UtensilsCrossed} tone="purple" />
        <KpiCard label="Vegetarian" value={planCounts.Veg || 0} sub="Pure veg counter" icon={CheckCircle2} tone="green" />
        <KpiCard label="Non-Veg / Egg" value={(planCounts['Non-Veg'] || 0) + (planCounts['Veg + Egg'] || 0)} sub={`${planCounts['Non-Veg'] || 0} Non-Veg · ${planCounts['Veg + Egg'] || 0} Veg+Egg`} icon={UtensilsCrossed} tone="amber" />
        <KpiCard label="Pending Rebates" value={data.messRebates.filter(r => r.status === 'Pending').length} sub="Outpass leave adjustments" icon={IndianRupee} tone="blue" />
      </div>

      <div className="hm-tabs">
        <button type="button" className={`hm-tab${tab === 'menu' ? ' is-active' : ''}`} onClick={() => setTab('menu')}>Weekly Menu Planner</button>
        <button type="button" className={`hm-tab${tab === 'rebates' ? ' is-active' : ''}`} onClick={() => setTab('rebates')}>Mess Rebates <span className="hm-tab__count">{data.messRebates.length}</span></button>
      </div>

      {tab === 'menu' ? (
        <div className="hm-panel">
          <div className="hm-panel__head"><div className="hm-panel__title"><UtensilsCrossed size={16} /><h2>Weekly Dining Schedule (click any meal to edit)</h2></div></div>
          <div className="hm-table-wrap">
            <table className="hm-table">
              <thead><tr><th>Day</th><th>Breakfast (7:30–9:00)</th><th>Lunch (12:30–2:00)</th><th>Snacks (4:30–5:30)</th><th>Dinner (7:30–9:00)</th></tr></thead>
              <tbody>
                {data.messMenu.map(row => (
                  <tr key={row.day}>
                    <td><strong>{row.day}</strong></td>
                    {['breakfast', 'lunch', 'snacks', 'dinner'].map(slot => (
                      <td key={slot} className="hm-menu-cell" onClick={() => setEditing({ day: row.day, slot, items: row[slot] })}>
                        {row[slot]}
                        <small>Click to edit</small>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="hm-panel">
          <div className="hm-table-wrap">
            <table className="hm-table">
              <thead><tr><th>Rebate ID</th><th>Student</th><th>Leave Dates</th><th className="is-num">Days</th><th className="is-num">Rebate Amt</th><th>Reason</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
              <tbody>
                {data.messRebates.map(r => (
                  <tr key={r.id}>
                    <td><span className="hm-code">{r.id}</span></td>
                    <td><div className="hm-cell-stack"><strong>{r.studentName}</strong><small>{r.rollNo}</small></div></td>
                    <td>{formatDate(r.fromDate)} – {formatDate(r.toDate)}</td>
                    <td className="is-num">{r.days}</td>
                    <td className="is-num">{formatINR(r.amount)}</td>
                    <td>{r.reason}</td>
                    <td className="is-center"><StatusPill>{r.status}</StatusPill></td>
                    <td className="is-actions">{r.status === 'Pending' && <div className="hm-row-actions">
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--good" onClick={() => decideRebate(r.id, 'Approved')}><Check size={13} /> Approve</button>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--danger" onClick={() => decideRebate(r.id, 'Rejected')}><X size={13} /> Reject</button>
                    </div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <ViewDialog title={`Edit ${editing.day} — ${editing.slot[0].toUpperCase() + editing.slot.slice(1)}`} icon={Edit3} onClose={() => setEditing(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setEditing(null)}>Cancel</button><button type="submit" form="hm-meal-form" className="hm-btn hm-btn--primary">Save Menu</button></>}>
          <form id="hm-meal-form" onSubmit={saveMeal}>
            <label className="hm-field">Menu Items *<textarea name="items" required defaultValue={editing.items} /></label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelComplaintsScreen({ data, updateData, toast }) {
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [modal, setModal] = useState(null)
  const blockMap = useMemo(() => new Map(data.blocks.map(b => [b.id, b])), [data.blocks])

  const rows = data.complaints.filter(c => (!statusFilter || c.status === statusFilter) && (!priorityFilter || c.priority === priorityFilter))

  const createTicket = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const id = makeId('CMP', data.complaints)
    updateData(d => ({
      ...d,
      complaints: [{
        id, studentName: String(fd.get('studentName')).trim(), blockId: String(fd.get('blockId')),
        roomNo: String(fd.get('roomNo')).trim().toUpperCase(), category: String(fd.get('category')),
        priority: String(fd.get('priority')), title: String(fd.get('title')).trim(),
        description: String(fd.get('description')).trim(), raisedOn: todayIso(),
        assignedTo: '', status: 'Open', resolution: '',
      }, ...d.complaints],
    }))
    toast(`Logged maintenance ticket ${id}.`, 'good')
    setModal(null)
  }

  const assignTech = e => {
    e.preventDefault()
    const tech = String(new FormData(e.target).get('assignedTo')).trim()
    updateData(d => ({ ...d, complaints: d.complaints.map(c => c.id === modal.row.id ? { ...c, assignedTo: tech, status: 'In Progress' } : c) }))
    toast(`Assigned ${modal.row.id} to ${tech}.`, 'good')
    setModal(null)
  }

  const resolveTicket = e => {
    e.preventDefault()
    const resolution = String(new FormData(e.target).get('resolution')).trim()
    updateData(d => ({ ...d, complaints: d.complaints.map(c => c.id === modal.row.id ? { ...c, resolution, status: 'Resolved' } : c) }))
    toast(`Resolved ticket ${modal.row.id}.`, 'good')
    setModal(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="MESS & FACILITIES"
        title="Maintenance & Complaints"
        subtitle="Track electrical, plumbing, Wi-Fi, carpentry, housekeeping, and security issues across all hostel blocks."
        actions={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal({ mode: 'create' })}><Plus size={14} /> Log Ticket</button>}
      />

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar">
            <select className="hm-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option><option>Open</option><option>Assigned</option><option>In Progress</option><option>Resolved</option>
            </select>
            <select className="hm-select" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}>
              <option value="">All priorities</option><option>Urgent</option><option>High</option><option>Normal</option><option>Low</option>
            </select>
          </div>
          <span className="hm-pill hm-pill--warn">{rows.filter(c => c.status !== 'Resolved').length} open</span>
        </div>

        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Ticket</th><th>Room / Block</th><th>Issue &amp; Category</th><th className="is-center">Priority</th><th>Assigned To</th><th>Raised On</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(c => (
                <tr key={c.id}>
                  <td><span className="hm-code">{c.id}</span></td>
                  <td><div className="hm-cell-stack"><strong>{c.roomNo}</strong><small>{blockMap.get(c.blockId)?.name}</small></div></td>
                  <td><div className="hm-cell-stack"><strong>{c.title}</strong><small>{c.category} · by {c.studentName}</small></div></td>
                  <td className="is-center"><StatusPill>{c.priority}</StatusPill></td>
                  <td>{c.assignedTo || 'Unassigned'}</td>
                  <td>{formatDate(c.raisedOn)}</td>
                  <td className="is-center"><StatusPill>{c.status}</StatusPill></td>
                  <td className="is-actions"><div className="hm-row-actions">
                    {c.status !== 'Resolved' ? <>
                      <button type="button" className="hm-btn hm-btn--sm" onClick={() => setModal({ mode: 'assign', row: c })}>Assign</button>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--good" onClick={() => setModal({ mode: 'resolve', row: c })}>Resolve</button>
                    </> : <button type="button" className="hm-icon-btn" title="View resolution" onClick={() => setModal({ mode: 'view', row: c })}><Eye size={14} /></button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal?.mode === 'create' && (
        <ViewDialog title="Log Maintenance Complaint" icon={Wrench} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-cmp-form" className="hm-btn hm-btn--primary">Submit Ticket</button></>}>
          <form id="hm-cmp-form" className="hm-form-grid" onSubmit={createTicket}>
            <label className="hm-field">Hostel Block<select name="blockId">{data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="hm-field">Room No *<input name="roomNo" required placeholder="e.g. A-201" /></label>
            <label className="hm-field">Category<select name="category"><option>Electrical</option><option>Plumbing</option><option>Wi-Fi</option><option>Carpentry</option><option>Housekeeping</option><option>Security</option></select></label>
            <label className="hm-field">Priority<select name="priority"><option>Normal</option><option>High</option><option>Urgent</option><option>Low</option></select></label>
            <label className="hm-field is-full">Reported By *<input name="studentName" required placeholder="Student or warden name" /></label>
            <label className="hm-field is-full">Issue Title *<input name="title" required placeholder="e.g. Ceiling fan not working" /></label>
            <label className="hm-field is-full">Description<textarea name="description" /></label>
          </form>
        </ViewDialog>
      )}

      {modal?.mode === 'assign' && (
        <ViewDialog title={`Assign ${modal.row.id}`} subtitle={modal.row.title} icon={Wrench} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-asg-form" className="hm-btn hm-btn--primary">Assign Staff</button></>}>
          <form id="hm-asg-form" onSubmit={assignTech}>
            <label className="hm-field">Technician / Team *<input name="assignedTo" required defaultValue={modal.row.assignedTo || 'Campus Maintenance Team'} /></label>
          </form>
        </ViewDialog>
      )}

      {modal?.mode === 'resolve' && (
        <ViewDialog title={`Resolve ${modal.row.id}`} subtitle={modal.row.title} icon={CheckCircle2} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-res-form" className="hm-btn hm-btn--primary">Mark Resolved</button></>}>
          <form id="hm-res-form" onSubmit={resolveTicket}>
            <label className="hm-field">Resolution Notes *<textarea name="resolution" required placeholder="Describe the repair/action completed..." /></label>
          </form>
        </ViewDialog>
      )}

      {modal?.mode === 'view' && (
        <ViewDialog title={`${modal.row.id} · Resolution`} icon={Eye} onClose={() => setModal(null)} showExport={false}
          footerContent={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal(null)}>Close</button>}>
          <dl className="hm-detail-grid">
            <div><dt>Room</dt><dd>{modal.row.roomNo}</dd></div>
            <div><dt>Handled By</dt><dd>{modal.row.assignedTo || '—'}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>Issue</dt><dd>{modal.row.title}</dd></div>
            <div style={{ gridColumn: '1 / -1' }}><dt>Resolution</dt><dd>{modal.row.resolution || '—'}</dd></div>
          </dl>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelFeesScreen({ data, updateData, toast }) {
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(null)

  const rows = data.fees.filter(f => (!statusFilter || f.status === statusFilter) && (!search.trim() || `${f.studentName} ${f.rollNo} ${f.roomNo}`.toLowerCase().includes(search.toLowerCase())))
  const totalBilled = data.fees.reduce((s, f) => s + f.total, 0)
  const totalPaid = data.fees.reduce((s, f) => s + f.paid, 0)
  const totalDue = totalBilled - totalPaid

  const recordPayment = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const amount = Math.min(Number(fd.get('amount') || 0), modal.row.balance)
    if (amount <= 0) return
    const mode = String(fd.get('mode'))
    const rcp = `HST-RCP-${Math.floor(3000 + Math.random() * 6999)}`
    updateData(d => ({
      ...d,
      fees: d.fees.map(f => {
        if (f.id !== modal.row.id) return f
        const paid = f.paid + amount
        const balance = Math.max(0, f.total - paid)
        const status = balance === 0 ? 'Paid' : 'Partial'
        return { ...f, paid, balance, status, receipts: [{ receiptNo: rcp, date: todayIso(), amount, mode }, ...(f.receipts || [])] }
      }),
      residents: d.residents.map(r => r.id === modal.row.studentId ? { ...r, feeStatus: modal.row.paid + amount >= modal.row.total ? 'Paid' : 'Partial' } : r),
    }))
    toast(`Recorded ${formatINR(amount)} (${rcp}) for ${modal.row.studentName}.`, 'good')
    setModal(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="FEES & SAFETY"
        title="Hostel & Mess Fees"
        subtitle="Track semester hostel rent, mess advance collections, pending dues, and instant payment receipts."
        actions={<button type="button" className="hm-btn" onClick={() => exportCsv('hostel-fees.csv', [{ key: 'rollNo', label: 'Roll No' }, { key: 'studentName', label: 'Student' }, { key: 'roomNo', label: 'Room' }, { key: 'hostelRent', label: 'Hostel Rent' }, { key: 'messFee', label: 'Mess Fee' }, { key: 'total', label: 'Total' }, { key: 'paid', label: 'Paid' }, { key: 'balance', label: 'Balance' }, { key: 'status', label: 'Status' }], rows)}><Download size={14} /> Export CSV</button>}
      />

      <div className="hm-kpis">
        <KpiCard label="Total Billed" value={formatINR(totalBilled)} sub={`${data.fees.length} semester ledgers`} icon={IndianRupee} tone="blue" />
        <KpiCard label="Collected" value={formatINR(totalPaid)} sub={`${Math.round((totalPaid / Math.max(1, totalBilled)) * 100)}% recovery`} icon={CheckCircle2} tone="green" />
        <KpiCard label="Pending Balance" value={formatINR(totalDue)} sub="Remaining dues" icon={IndianRupee} tone="amber" />
        <KpiCard label="Overdue Accounts" value={data.fees.filter(f => f.status === 'Overdue').length} sub="Send reminder notices" icon={BellRing} tone="rose" />
      </div>

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar">
            <label className="hm-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search roll no, student or room..." /></label>
            <select className="hm-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option><option>Paid</option><option>Partial</option><option>Overdue</option>
            </select>
          </div>
        </div>
        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Student</th><th>Room</th><th className="is-num">Rent</th><th className="is-num">Mess</th><th className="is-num">Total</th><th className="is-num">Paid</th><th className="is-num">Balance</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(f => (
                <tr key={f.id}>
                  <td><div className="hm-cell-stack"><strong>{f.studentName}</strong><small>{f.rollNo}</small></div></td>
                  <td>{f.roomNo}</td>
                  <td className="is-num">{formatINR(f.hostelRent)}</td>
                  <td className="is-num">{formatINR(f.messFee)}</td>
                  <td className="is-num"><strong>{formatINR(f.total)}</strong></td>
                  <td className="is-num" style={{ color: '#16a34a' }}>{formatINR(f.paid)}</td>
                  <td className="is-num" style={{ color: f.balance > 0 ? '#be123c' : 'inherit' }}><strong>{formatINR(f.balance)}</strong></td>
                  <td className="is-center"><StatusPill>{f.status}</StatusPill></td>
                  <td className="is-actions"><div className="hm-row-actions">
                    <button type="button" className="hm-icon-btn" title="View receipts" onClick={() => setModal({ mode: 'view', row: f })}><Eye size={14} /></button>
                    {f.balance > 0 && <button type="button" className="hm-btn hm-btn--sm hm-btn--primary" onClick={() => setModal({ mode: 'pay', row: f })}>Record Pay</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal?.mode === 'pay' && (
        <ViewDialog title={`Record Payment — ${modal.row.studentName}`} subtitle={`Balance due: ${formatINR(modal.row.balance)}`} icon={IndianRupee} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-pay-form" className="hm-btn hm-btn--primary">Confirm Receipt</button></>}>
          <form id="hm-pay-form" className="hm-form-grid" onSubmit={recordPayment}>
            <label className="hm-field">Amount (₹) *<input name="amount" type="number" min="1" max={modal.row.balance} defaultValue={modal.row.balance} required /></label>
            <label className="hm-field">Payment Mode<select name="mode"><option>UPI</option><option>NEFT</option><option>Card</option><option>Cash</option></select></label>
          </form>
        </ViewDialog>
      )}

      {modal?.mode === 'view' && (
        <ViewDialog title={`${modal.row.studentName} · Receipts`} subtitle={`${modal.row.rollNo} · ${modal.row.semester}`} icon={Printer} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => window.print()}><Printer size={14} /> Print</button><button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal(null)}>Close</button></>}>
          {(modal.row.receipts || []).length ? modal.row.receipts.map(rcp => (
            <div key={rcp.receiptNo} className="hm-queue__item" style={{ border: '1px solid var(--border)', borderRadius: 9, marginBottom: 8 }}>
              <div><strong>{rcp.receiptNo}</strong><small>{formatDate(rcp.date)} · {rcp.mode}</small></div>
              <strong>{formatINR(rcp.amount)}</strong>
            </div>
          )) : <div className="hm-empty"><strong>No payments recorded yet</strong></div>}
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelNoticesScreen({ data, updateData, toast }) {
  const [open, setOpen] = useState(false)
  const publish = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const id = makeId('NTC', data.notices)
    updateData(d => ({
      ...d,
      notices: [{
        id, title: String(fd.get('title')).trim(), audience: String(fd.get('audience')),
        category: String(fd.get('category')), date: todayIso(),
        pinned: fd.get('pinned') === 'on', body: String(fd.get('body')).trim(),
      }, ...d.notices],
    }))
    toast('Published hostel notice.', 'good')
    setOpen(false)
  }
  const togglePin = id => updateData(d => ({ ...d, notices: d.notices.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n) }))
  const remove = id => { updateData(d => ({ ...d, notices: d.notices.filter(n => n.id !== id) })); toast('Removed notice.', 'warn') }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="FEES & SAFETY"
        title="Notices, Rules & Contacts"
        subtitle="Publish hostel circulars, inspection notices, curfew timings, and emergency warden contacts."
        actions={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setOpen(true)}><Plus size={14} /> Publish Notice</button>}
      />

      <div className="hm-grid-dash">
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {[...data.notices].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map(n => (
            <article className={`hm-notice-card${n.pinned ? ' is-pinned' : ''}`} key={n.id}>
              <div className="hm-notice-card__head">
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                    <StatusPill tone={n.pinned ? 'info' : ''}>{n.category}</StatusPill>
                    <span className="hm-chip">{n.audience}</span>
                    {n.pinned && <span className="hm-pill hm-pill--purple">Pinned</span>}
                  </div>
                  <h3>{n.title}</h3>
                  <small style={{ color: 'var(--text-muted)', fontSize: 11 }}>Published {formatDate(n.date)}</small>
                </div>
                <div className="hm-row-actions">
                  <button type="button" className="hm-icon-btn" title="Pin/Unpin" onClick={() => togglePin(n.id)}><Pin size={14} /></button>
                  <button type="button" className="hm-icon-btn hm-icon-btn--danger" title="Delete" onClick={() => remove(n.id)}><Trash2 size={14} /></button>
                </div>
              </div>
              <p>{n.body}</p>
            </article>
          ))}
        </div>

        <section className="hm-panel" style={{ alignSelf: 'start' }}>
          <header className="hm-panel__head"><div className="hm-panel__title"><BellRing size={16} /><h2>Rules &amp; Emergency Helplines</h2></div></header>
          <div className="hm-panel__body" style={{ display: 'grid', gap: 12 }}>
            <div className="hm-block-meta" style={{ gridTemplateColumns: '1fr' }}>
              <div><span>Boys Hostel Curfew</span><strong>9:30 PM (Biometric Roll Call)</strong></div>
              <div><span>Girls Hostel Curfew</span><strong>8:30 PM (Biometric Roll Call)</strong></div>
              <div><span>Visiting Hours</span><strong>4:00 PM – 6:30 PM (Weekdays) · 10:00 AM – 6:00 PM (Sun)</strong></div>
              <div><span>Campus Security Control</span><strong>+91 866 245 9900 (24×7)</strong></div>
              <div><span>Anti-Ragging Helpline</span><strong>1800-180-5522 (Toll-Free)</strong></div>
              <div><span>Campus Ambulance / Medical</span><strong>+91 98480 99108</strong></div>
            </div>
          </div>
        </section>
      </div>

      {open && (
        <ViewDialog title="Publish Hostel Notice" icon={BellRing} onClose={() => setOpen(false)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setOpen(false)}>Cancel</button><button type="submit" form="hm-ntc-form" className="hm-btn hm-btn--primary">Publish Notice</button></>}>
          <form id="hm-ntc-form" className="hm-form-grid" onSubmit={publish}>
            <label className="hm-field is-full">Title *<input name="title" required /></label>
            <label className="hm-field">Audience<select name="audience"><option>All Hostels</option><option>Boys Hostels</option><option>Girls Hostels</option></select></label>
            <label className="hm-field">Category<select name="category"><option>Rule Update</option><option>Maintenance</option><option>Fees</option><option>Event</option><option>Safety</option></select></label>
            <label className="hm-field is-full">Message *<textarea name="body" required /></label>
            <label className="hm-field is-full" style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row' }}><input name="pinned" type="checkbox" style={{ width: 16, minHeight: 16 }} /> Pin to top of notice board</label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelReportsScreen({ data, onResetDemo, toast }) {
  const blockRows = useMemo(() => data.blocks.map(b => {
    const beds = data.rooms.filter(r => r.blockId === b.id).flatMap(r => r.beds)
    const occ = beds.filter(x => x.status === 'Occupied').length
    const fees = data.fees.filter(f => f.blockId === b.id)
    const billed = fees.reduce((s, f) => s + f.total, 0)
    const collected = fees.reduce((s, f) => s + f.paid, 0)
    const openCmp = data.complaints.filter(c => c.blockId === b.id && c.status !== 'Resolved').length
    return { code: b.code, name: b.name, type: b.type, warden: b.warden, totalBeds: beds.length, occupied: occ, vacant: beds.length - occ, pct: beds.length ? Math.round((occ / beds.length) * 100) : 0, billed, collected, pending: billed - collected, openCmp }
  }), [data])

  const exports = [
    ['Block Occupancy Report', 'Capacity, occupied beds, vacancies, and fill % by block.', () => exportCsv('hostel-occupancy-report.csv', [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Block' }, { key: 'totalBeds', label: 'Total Beds' }, { key: 'occupied', label: 'Occupied' }, { key: 'vacant', label: 'Vacant' }, { key: 'pct', label: 'Occupancy %' }], blockRows)],
    ['Hostel & Mess Fee Report', 'Semester fee demand, collection, and pending dues per resident.', () => exportCsv('hostel-fee-report.csv', [{ key: 'rollNo', label: 'Roll No' }, { key: 'studentName', label: 'Student' }, { key: 'total', label: 'Billed' }, { key: 'paid', label: 'Paid' }, { key: 'balance', label: 'Balance' }, { key: 'status', label: 'Status' }], data.fees)],
    ['Complaints & SLA Report', 'Maintenance tickets with category, priority, assignee, and resolution.', () => exportCsv('hostel-complaints-report.csv', [{ key: 'id', label: 'Ticket' }, { key: 'roomNo', label: 'Room' }, { key: 'category', label: 'Category' }, { key: 'priority', label: 'Priority' }, { key: 'status', label: 'Status' }, { key: 'assignedTo', label: 'Assigned To' }, { key: 'resolution', label: 'Resolution' }], data.complaints)],
    ['Outpass & Gate Register', 'Approved, active, overdue, and returned student outpasses.', () => exportCsv('hostel-outpass-report.csv', [{ key: 'id', label: 'ID' }, { key: 'studentName', label: 'Student' }, { key: 'rollNo', label: 'Roll No' }, { key: 'type', label: 'Type' }, { key: 'destination', label: 'Destination' }, { key: 'status', label: 'Status' }], data.outpasses)],
    ['Visitors Log Export', 'Complete guardian and guest entry/exit register.', () => exportCsv('hostel-visitors-report.csv', [{ key: 'id', label: 'Pass' }, { key: 'visitorName', label: 'Visitor' }, { key: 'studentName', label: 'Student' }, { key: 'date', label: 'Date' }, { key: 'checkIn', label: 'Check In' }, { key: 'checkOut', label: 'Check Out' }, { key: 'status', label: 'Status' }], data.visitors)],
    ['Residents Directory Export', 'Full student roster with room, guardian, and mess plan.', () => exportCsv('hostel-residents-report.csv', [{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'branch', label: 'Branch' }, { key: 'year', label: 'Year' }, { key: 'roomNo', label: 'Room' }, { key: 'guardianPhone', label: 'Guardian Phone' }, { key: 'messPlan', label: 'Mess Plan' }], data.residents)],
  ]

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="REPORTS & ANALYTICS"
        title="Hostel Reports & Exports"
        subtitle="Executive block-wise occupancy, fee recovery, complaint resolution, and one-click CSV exports."
        actions={<>
          <button type="button" className="hm-btn" onClick={() => window.print()}><Printer size={14} /> Print Summary</button>
          <button type="button" className="hm-btn" onClick={() => { onResetDemo(); toast('Demo data restored to default seed.', 'good') }}><RefreshCw size={14} /> Reset Demo Data</button>
        </>}
      />

      <section className="hm-panel">
        <header className="hm-panel__head"><div className="hm-panel__title"><BarChart3 size={16} /><h2>Block-wise Summary Matrix</h2></div></header>
        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Block</th><th>Type</th><th>Warden</th><th className="is-num">Beds</th><th className="is-num">Occupied</th><th className="is-num">Fill %</th><th className="is-num">Collected</th><th className="is-num">Pending</th><th className="is-center">Open Issues</th></tr></thead>
            <tbody>
              {blockRows.map(b => (
                <tr key={b.code}>
                  <td><div className="hm-cell-stack"><strong>{b.name}</strong><small>{b.code}</small></div></td>
                  <td>{b.type}</td>
                  <td>{b.warden}</td>
                  <td className="is-num">{b.totalBeds}</td>
                  <td className="is-num">{b.occupied}</td>
                  <td className="is-num"><strong>{b.pct}%</strong></td>
                  <td className="is-num" style={{ color: '#16a34a' }}>{formatINR(b.collected)}</td>
                  <td className="is-num" style={{ color: b.pending > 0 ? '#be123c' : 'inherit' }}>{formatINR(b.pending)}</td>
                  <td className="is-center"><StatusPill tone={b.openCmp > 1 ? 'warn' : 'good'}>{b.openCmp}</StatusPill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="hm-grid-3">
        {exports.map(([title, desc, fn]) => (
          <article className="hm-kpi" key={title} style={{ justifyContent: 'space-between' }}>
            <div>
              <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{title}</strong>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{desc}</p>
            </div>
            <button type="button" className="hm-btn hm-btn--primary hm-btn--sm" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => { fn(); toast(`Downloaded ${title}.`, 'good') }}>
              <Download size={13} /> Download CSV
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}
