import { useMemo, useState } from 'react'
import {
  BedDouble, Check, CheckCircle2, ClipboardCheck, DoorOpen, Download, Eye,
  LogOut, Plus, Search, ShieldCheck, UserPlus, Users, X,
} from 'lucide-react'
import ViewDialog from '../../../components/ViewDialog.jsx'
import { exportCsv, formatDate, makeId, nowTimeLabel, todayIso } from './hostelDemoStore.js'
import { PageHead, StatusPill } from './HostelDashboardAndInfra.jsx'

export function HostelResidentsScreen({ data, updateData, toast }) {
  const [search, setSearch] = useState('')
  const [blockFilter, setBlockFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [selected, setSelected] = useState(null)

  const blockMap = useMemo(() => new Map(data.blocks.map(b => [b.id, b])), [data.blocks])
  const branches = useMemo(() => [...new Set(data.residents.map(r => r.branch))].sort(), [data.residents])
  const rows = useMemo(() => data.residents.filter(r =>
    (!blockFilter || r.blockId === blockFilter) &&
    (!branchFilter || r.branch === branchFilter) &&
    (!search.trim() || `${r.name} ${r.rollNo} ${r.roomNo} ${r.guardian} ${r.phone}`.toLowerCase().includes(search.toLowerCase())),
  ), [data.residents, blockFilter, branchFilter, search])

  const checkOut = student => {
    updateData(d => ({
      ...d,
      residents: d.residents.map(r => r.id === student.id ? { ...r, status: 'Checked Out' } : r),
      rooms: d.rooms.map(rm => rm.id === student.roomId ? { ...rm, beds: rm.beds.map(b => b.studentId === student.id ? { ...b, status: 'Available', studentId: null } : b) } : rm),
    }))
    toast(`${student.name} checked out; bed ${student.roomNo} · ${student.bedLabel} is now Available.`, 'good')
    setSelected(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="RESIDENTS & ALLOCATION"
        title="Residents Directory"
        subtitle="All B.Tech hostel residents with room assignment, guardian contacts, mess plan, and fee standing."
        actions={<button type="button" className="hm-btn" onClick={() => exportCsv('hostel-residents.csv', [
          { key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Student' }, { key: 'branch', label: 'Branch' },
          { key: 'year', label: 'Year' }, { key: 'block', label: 'Block', value: r => blockMap.get(r.blockId)?.name || r.blockId },
          { key: 'roomNo', label: 'Room' }, { key: 'bedLabel', label: 'Bed' }, { key: 'messPlan', label: 'Mess Plan' },
          { key: 'guardian', label: 'Guardian' }, { key: 'guardianPhone', label: 'Guardian Phone' }, { key: 'feeStatus', label: 'Fee Status' }, { key: 'status', label: 'Status' },
        ], rows)}><Download size={14} /> Export CSV</button>}
      />

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar" style={{ flex: 1 }}>
            <label className="hm-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search roll no, name, room, guardian..." /></label>
            <select className="hm-select" value={blockFilter} onChange={e => setBlockFilter(e.target.value)}>
              <option value="">All blocks</option>
              {data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select className="hm-select" value={branchFilter} onChange={e => setBranchFilter(e.target.value)}>
              <option value="">All branches</option>
              {branches.map(br => <option key={br}>{br}</option>)}
            </select>
          </div>
          <span className="hm-pill hm-pill--info">{rows.length} residents</span>
        </div>

        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Roll No</th><th>Resident</th><th>Branch / Year</th><th>Block &amp; Room</th><th>Guardian</th><th>Mess Plan</th><th className="is-center">Fees</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td><span className="hm-code">{r.rollNo}</span></td>
                  <td><div className="hm-cell-stack"><strong>{r.name}</strong><small>{r.phone}</small></div></td>
                  <td>{r.branch} · {r.year}</td>
                  <td><div className="hm-cell-stack"><strong>{r.roomNo} ({r.bedLabel})</strong><small>{blockMap.get(r.blockId)?.name}</small></div></td>
                  <td><div className="hm-cell-stack"><strong>{r.guardian}</strong><small>{r.guardianPhone}</small></div></td>
                  <td>{r.messPlan}</td>
                  <td className="is-center"><StatusPill>{r.feeStatus}</StatusPill></td>
                  <td className="is-center"><StatusPill>{r.status}</StatusPill></td>
                  <td className="is-actions"><div className="hm-row-actions">
                    <button type="button" className="hm-icon-btn" title="View profile" onClick={() => setSelected(r)}><Eye size={14} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <div className="hm-empty"><strong>No matching residents</strong><span>Try clearing your search or filters.</span></div>}
        </div>
      </div>

      {selected && (
        <ViewDialog title={selected.name} subtitle={`${selected.rollNo} · ${selected.branch} (${selected.year})`} icon={Users} onClose={() => setSelected(null)} showExport={false}
          footerContent={<>
            {selected.status !== 'Checked Out' && <button type="button" className="hm-btn hm-btn--danger" onClick={() => checkOut(selected)}><LogOut size={14} /> Check Out &amp; Vacate Bed</button>}
            <button type="button" className="hm-btn hm-btn--primary" onClick={() => setSelected(null)}>Close</button>
          </>}>
          <dl className="hm-detail-grid">
            <div><dt>Hostel Block</dt><dd>{blockMap.get(selected.blockId)?.name}</dd></div>
            <div><dt>Room &amp; Bed</dt><dd>{selected.roomNo} · {selected.bedLabel}</dd></div>
            <div><dt>Student Phone</dt><dd>{selected.phone}</dd></div>
            <div><dt>Email</dt><dd>{selected.email}</dd></div>
            <div><dt>Parent / Guardian</dt><dd>{selected.guardian}</dd></div>
            <div><dt>Guardian Phone</dt><dd>{selected.guardianPhone}</dd></div>
            <div><dt>Mess Plan</dt><dd>{selected.messPlan}</dd></div>
            <div><dt>Check-In Date</dt><dd>{formatDate(selected.checkIn)}</dd></div>
            <div><dt>Fee Status</dt><dd><StatusPill>{selected.feeStatus}</StatusPill></dd></div>
            <div><dt>Resident Status</dt><dd><StatusPill>{selected.status}</StatusPill></dd></div>
          </dl>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelAllocationsScreen({ data, updateData, toast }) {
  const [statusFilter, setStatusFilter] = useState('')
  const [modal, setModal] = useState(null)
  const blockMap = useMemo(() => new Map(data.blocks.map(b => [b.id, b])), [data.blocks])

  const availableBeds = useMemo(() => data.rooms.flatMap(r =>
    r.beds.filter(b => b.status === 'Available').map(b => ({ roomId: r.id, roomNo: r.number, blockId: r.blockId, blockName: blockMap.get(r.blockId)?.name, bedId: b.id, bedLabel: b.label, label: `${blockMap.get(r.blockId)?.code} · ${r.number} · ${b.label} (${r.roomType} ${r.acType})` })),
  ), [data.rooms, blockMap])

  const rows = data.allocations.filter(a => !statusFilter || a.status === statusFilter)

  const approveAllocation = e => {
    e.preventDefault()
    const choice = String(new FormData(e.target).get('bedId'))
    const slot = availableBeds.find(b => b.bedId === choice)
    if (!slot) return
    const req = modal.row
    const newResId = makeId('RES', data.residents)
    updateData(d => ({
      ...d,
      allocations: d.allocations.map(a => a.id === req.id ? { ...a, status: 'Approved', assignedRoom: `${slot.roomNo} · ${slot.bedLabel}` } : a),
      rooms: d.rooms.map(r => r.id === slot.roomId ? { ...r, beds: r.beds.map(b => b.id === slot.bedId ? { ...b, status: 'Occupied', studentId: newResId } : b) } : r),
      residents: req.requestType === 'New Allocation' ? [{
        id: newResId, rollNo: req.rollNo, name: req.studentName, gender: req.gender, branch: req.branch, year: req.year,
        phone: req.phone, email: `${req.rollNo.toLowerCase()}@student.edu.in`, guardian: req.guardian, guardianPhone: req.guardianPhone,
        blockId: slot.blockId, roomId: slot.roomId, roomNo: slot.roomNo, bedLabel: slot.bedLabel, messPlan: 'Veg', feeStatus: 'Partial', checkIn: todayIso(), status: 'Active',
      }, ...d.residents] : d.residents,
    }))
    toast(`Assigned ${req.studentName} to ${slot.roomNo} (${slot.bedLabel}). Bed matrix updated.`, 'good')
    setModal(null)
  }

  const rejectRequest = req => {
    updateData(d => ({ ...d, allocations: d.allocations.map(a => a.id === req.id ? { ...a, status: 'Rejected' } : a) }))
    toast(`Rejected allocation request ${req.id}.`, 'warn')
  }

  const createRequest = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const id = makeId('ALC', data.allocations)
    updateData(d => ({
      ...d,
      allocations: [{
        id, studentName: String(fd.get('studentName')).trim(), rollNo: String(fd.get('rollNo')).trim().toUpperCase(),
        gender: String(fd.get('gender')), branch: String(fd.get('branch')), year: String(fd.get('year')),
        phone: String(fd.get('phone')), guardian: String(fd.get('guardian')), guardianPhone: String(fd.get('guardianPhone')),
        requestType: String(fd.get('requestType')), preferredBlockId: String(fd.get('preferredBlockId')),
        preferredType: String(fd.get('preferredType')), submittedOn: todayIso(), reason: String(fd.get('reason')),
        status: 'Pending', assignedRoom: '',
      }, ...d.allocations],
    }))
    toast(`Created allocation request ${id}.`, 'good')
    setModal(null)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="RESIDENTS & ALLOCATION"
        title="Room Allocations & Transfers"
        subtitle="Review student room applications and assign vacant beds live—approvals immediately update the Bed Matrix and Residents Directory."
        actions={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setModal({ mode: 'create' })}><UserPlus size={14} /> New Request</button>}
      />

      <div className="hm-tabs">
        {['', 'Pending', 'Approved', 'Rejected'].map(st => (
          <button key={st || 'all'} type="button" className={`hm-tab${statusFilter === st ? ' is-active' : ''}`} onClick={() => setStatusFilter(st)}>
            {st || 'All Requests'} <span className="hm-tab__count">{data.allocations.filter(a => !st || a.status === st).length}</span>
          </button>
        ))}
      </div>

      <div className="hm-panel">
        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Request</th><th>Student</th><th>Type</th><th>Preferred</th><th>Submitted</th><th>Assigned Bed</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(a => (
                <tr key={a.id}>
                  <td><span className="hm-code">{a.id}</span></td>
                  <td><div className="hm-cell-stack"><strong>{a.studentName} ({a.rollNo})</strong><small>{a.branch} · {a.year} · {a.gender}</small></div></td>
                  <td>{a.requestType}</td>
                  <td><div className="hm-cell-stack"><strong>{blockMap.get(a.preferredBlockId)?.name}</strong><small>{a.preferredType}</small></div></td>
                  <td>{formatDate(a.submittedOn)}</td>
                  <td>{a.assignedRoom || '—'}</td>
                  <td className="is-center"><StatusPill>{a.status}</StatusPill></td>
                  <td className="is-actions"><div className="hm-row-actions">
                    {a.status === 'Pending' ? <>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--good" onClick={() => setModal({ mode: 'approve', row: a })}><BedDouble size={13} /> Assign Bed</button>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--danger" onClick={() => rejectRequest(a)}><X size={13} /> Reject</button>
                    </> : <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Processed</span>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal?.mode === 'approve' && (
        <ViewDialog title={`Assign Bed — ${modal.row.studentName}`} subtitle={`${modal.row.requestType} · Prefers ${modal.row.preferredType}`} icon={BedDouble} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-assign-form" className="hm-btn hm-btn--primary" disabled={!availableBeds.length}>Approve &amp; Assign</button></>}>
          <form id="hm-assign-form" className="hm-form-grid" onSubmit={approveAllocation}>
            <label className="hm-field is-full">Select Available Bed *
              <select name="bedId" required defaultValue={availableBeds.find(b => b.blockId === modal.row.preferredBlockId)?.bedId || availableBeds[0]?.bedId || ''}>
                {availableBeds.map(b => <option key={b.bedId} value={b.bedId}>{b.label}</option>)}
              </select>
            </label>
            <div className="hm-field is-full" style={{ padding: 10, borderRadius: 8, background: 'var(--surface-soft)', fontWeight: 500 }}>
              <strong>Student Reason:</strong> {modal.row.reason}
            </div>
          </form>
        </ViewDialog>
      )}

      {modal?.mode === 'create' && (
        <ViewDialog title="New Room Allocation Request" icon={UserPlus} onClose={() => setModal(null)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setModal(null)}>Cancel</button><button type="submit" form="hm-alc-new" className="hm-btn hm-btn--primary">Submit Request</button></>}>
          <form id="hm-alc-new" className="hm-form-grid" onSubmit={createRequest}>
            <label className="hm-field">Student Name *<input name="studentName" required /></label>
            <label className="hm-field">Roll No *<input name="rollNo" required placeholder="e.g. 25REC0560" /></label>
            <label className="hm-field">Gender<select name="gender"><option>Male</option><option>Female</option></select></label>
            <label className="hm-field">Branch<select name="branch"><option>CSE</option><option>ECE</option><option>EEE</option><option>AI&DS</option><option>ME</option><option>Civil</option></select></label>
            <label className="hm-field">Year<select name="year"><option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option></select></label>
            <label className="hm-field">Request Type<select name="requestType"><option>New Allocation</option><option>Room Transfer</option></select></label>
            <label className="hm-field">Preferred Block<select name="preferredBlockId">{data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="hm-field">Preferred Room Type<select name="preferredType"><option>Double · Non-AC</option><option>Double · AC</option><option>Triple · Non-AC</option><option>Single · AC</option></select></label>
            <label className="hm-field">Student Phone<input name="phone" defaultValue="+91 " /></label>
            <label className="hm-field">Guardian Name<input name="guardian" /></label>
            <label className="hm-field">Guardian Phone<input name="guardianPhone" defaultValue="+91 " /></label>
            <label className="hm-field is-full">Reason / Notes<textarea name="reason" required /></label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelAttendanceScreen({ data, updateData, toast }) {
  const [date, setDate] = useState(todayIso())
  const [blockFilter, setBlockFilter] = useState('')
  const dayMap = data.attendance[date] || {}
  const activeResidents = useMemo(() => data.residents.filter(r => r.status !== 'Checked Out' && (!blockFilter || r.blockId === blockFilter)), [data.residents, blockFilter])

  const counts = useMemo(() => activeResidents.reduce((acc, r) => {
    const s = dayMap[r.id] || 'Present'
    acc[s] = (acc[s] || 0) + 1
    return acc
  }, { Present: 0, Absent: 0, Outpass: 0, Medical: 0 }), [activeResidents, dayMap])

  const mark = (studentId, value) => {
    updateData(d => ({ ...d, attendance: { ...d.attendance, [date]: { ...(d.attendance[date] || {}), [studentId]: value } } }))
  }
  const markAllPresent = () => {
    const updated = { ...(data.attendance[date] || {}) }
    activeResidents.forEach(r => { updated[r.id] = 'Present' })
    updateData(d => ({ ...d, attendance: { ...d.attendance, [date]: updated } }))
    toast(`Marked all ${activeResidents.length} residents Present for ${formatDate(date)}.`, 'good')
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="DAILY OPERATIONS"
        title="Attendance & Night Roll Call"
        subtitle="Record nightly biometric / warden roll call for every resident by block and date."
        actions={<>
          <button type="button" className="hm-btn" onClick={() => exportCsv(`hostel-attendance-${date}.csv`, [{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Student' }, { key: 'roomNo', label: 'Room' }, { key: 'status', label: 'Attendance', value: r => dayMap[r.id] || 'Present' }], activeResidents)}><Download size={14} /> Export CSV</button>
          <button type="button" className="hm-btn hm-btn--primary" onClick={markAllPresent}><CheckCircle2 size={14} /> Mark All Present</button>
        </>}
      />

      <div className="hm-kpis">
        <article className="hm-kpi"><span className="hm-kpi__label">Present</span><strong className="hm-kpi__val" style={{ color: '#16a34a' }}>{counts.Present}</strong><small className="hm-kpi__sub">Verified in hostel</small></article>
        <article className="hm-kpi"><span className="hm-kpi__label">Absent</span><strong className="hm-kpi__val" style={{ color: '#e11d48' }}>{counts.Absent}</strong><small className="hm-kpi__sub">Requires parent follow-up</small></article>
        <article className="hm-kpi"><span className="hm-kpi__label">On Outpass</span><strong className="hm-kpi__val" style={{ color: '#d97706' }}>{counts.Outpass}</strong><small className="hm-kpi__sub">Approved leave/day-out</small></article>
        <article className="hm-kpi"><span className="hm-kpi__label">Medical Leave</span><strong className="hm-kpi__val" style={{ color: '#2563eb' }}>{counts.Medical}</strong><small className="hm-kpi__sub">Sick bay / home rest</small></article>
      </div>

      <div className="hm-panel">
        <div className="hm-panel__head">
          <div className="hm-toolbar">
            <input type="date" className="hm-select" value={date} onChange={e => setDate(e.target.value)} />
            <select className="hm-select" value={blockFilter} onChange={e => setBlockFilter(e.target.value)}>
              <option value="">All blocks</option>
              {data.blocks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <button type="button" className="hm-btn hm-btn--sm hm-btn--good" onClick={() => toast(`Roll call saved for ${formatDate(date)}.`, 'good')}><ClipboardCheck size={14} /> Save Roll Call</button>
        </div>

        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Roll No</th><th>Resident</th><th>Room</th><th>Branch / Year</th><th className="is-actions">Mark Attendance</th></tr></thead>
            <tbody>
              {activeResidents.map(r => {
                const st = dayMap[r.id] || 'Present'
                return (
                  <tr key={r.id}>
                    <td><span className="hm-code">{r.rollNo}</span></td>
                    <td><strong>{r.name}</strong></td>
                    <td>{r.roomNo} ({r.bedLabel})</td>
                    <td>{r.branch} · {r.year}</td>
                    <td className="is-actions">
                      <div className="hm-seg">
                        {[['Present', 'is-present'], ['Absent', 'is-absent'], ['Outpass', 'is-outpass'], ['Medical', 'is-medical']].map(([val, cls]) => (
                          <button type="button" key={val} className={st === val ? cls : ''} onClick={() => mark(r.id, val)}>{val}</button>
                        ))}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export function HostelOutpassesScreen({ data, updateData, toast }) {
  const [statusFilter, setStatusFilter] = useState('')
  const [openAdd, setOpenAdd] = useState(false)
  const rows = data.outpasses.filter(o => !statusFilter || o.status === statusFilter)

  const setStatus = (id, status, extra = {}) => {
    updateData(d => ({ ...d, outpasses: d.outpasses.map(o => o.id === id ? { ...o, status, ...extra } : o) }))
    toast(`Outpass ${id} updated to ${status}.`, status === 'Rejected' ? 'warn' : 'good')
  }

  const createOutpass = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const student = data.residents.find(r => r.id === fd.get('studentId'))
    if (!student) return
    const id = makeId('OUT', data.outpasses)
    updateData(d => ({
      ...d,
      outpasses: [{
        id, studentId: student.id, studentName: student.name, rollNo: student.rollNo,
        blockId: student.blockId, roomNo: student.roomNo, type: String(fd.get('type')),
        fromDate: String(fd.get('fromDate')), toDate: String(fd.get('toDate')),
        outTime: '', returnTime: '', destination: String(fd.get('destination')).trim(),
        reason: String(fd.get('reason')).trim(), parentVerified: fd.get('parentVerified') === 'on', status: 'Pending',
      }, ...d.outpasses],
    }))
    toast(`Created outpass ${id} for ${student.name}.`, 'good')
    setOpenAdd(false)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="DAILY OPERATIONS"
        title="Outpass & Gate Log"
        subtitle="Approve student day-out, home-outpass, and emergency leave requests with live gate exit and return timestamps."
        actions={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setOpenAdd(true)}><Plus size={14} /> Issue Outpass</button>}
      />

      <div className="hm-tabs">
        {['', 'Pending', 'Out', 'Overdue', 'Returned', 'Rejected'].map(st => (
          <button key={st || 'all'} type="button" className={`hm-tab${statusFilter === st ? ' is-active' : ''}`} onClick={() => setStatusFilter(st)}>
            {st || 'All'} <span className="hm-tab__count">{data.outpasses.filter(o => !st || o.status === st).length}</span>
          </button>
        ))}
      </div>

      <div className="hm-panel">
        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Outpass</th><th>Student</th><th>Type &amp; Reason</th><th>Dates</th><th>Gate Times</th><th className="is-center">Parent OK</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={o.id}>
                  <td><span className="hm-code">{o.id}</span></td>
                  <td><div className="hm-cell-stack"><strong>{o.studentName}</strong><small>{o.rollNo} · {o.roomNo}</small></div></td>
                  <td><div className="hm-cell-stack"><strong>{o.type} → {o.destination}</strong><small>{o.reason}</small></div></td>
                  <td>{formatDate(o.fromDate)}{o.toDate !== o.fromDate ? ` – ${formatDate(o.toDate)}` : ''}</td>
                  <td><div className="hm-cell-stack"><small>Out: {o.outTime || '—'}</small><small>In: {o.returnTime || '—'}</small></div></td>
                  <td className="is-center"><StatusPill tone={o.parentVerified ? 'good' : 'warn'}>{o.parentVerified ? 'Verified' : 'Pending'}</StatusPill></td>
                  <td className="is-center"><StatusPill>{o.status}</StatusPill></td>
                  <td className="is-actions"><div className="hm-row-actions">
                    {o.status === 'Pending' && <>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--good" onClick={() => setStatus(o.id, 'Out', { outTime: nowTimeLabel(), parentVerified: true })}><Check size={13} /> Approve &amp; Out</button>
                      <button type="button" className="hm-btn hm-btn--sm hm-btn--danger" onClick={() => setStatus(o.id, 'Rejected')}><X size={13} /> Reject</button>
                    </>}
                    {(o.status === 'Out' || o.status === 'Overdue') && <button type="button" className="hm-btn hm-btn--sm hm-btn--primary" onClick={() => setStatus(o.id, 'Returned', { returnTime: nowTimeLabel() })}><DoorOpen size={13} /> Mark Returned</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {openAdd && (
        <ViewDialog title="Issue New Outpass" icon={DoorOpen} onClose={() => setOpenAdd(false)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setOpenAdd(false)}>Cancel</button><button type="submit" form="hm-out-form" className="hm-btn hm-btn--primary">Create Outpass</button></>}>
          <form id="hm-out-form" className="hm-form-grid" onSubmit={createOutpass}>
            <label className="hm-field is-full">Resident Student<select name="studentId" required>{data.residents.filter(r => r.status !== 'Checked Out').map(r => <option key={r.id} value={r.id}>{r.name} ({r.rollNo} · {r.roomNo})</option>)}</select></label>
            <label className="hm-field">Outpass Type<select name="type"><option>Day Out</option><option>Home Outpass</option><option>Medical Leave</option><option>Emergency</option></select></label>
            <label className="hm-field">Destination *<input name="destination" required placeholder="e.g. Vijayawada" /></label>
            <label className="hm-field">From Date<input name="fromDate" type="date" defaultValue={todayIso()} /></label>
            <label className="hm-field">To Date<input name="toDate" type="date" defaultValue={todayIso()} /></label>
            <label className="hm-field is-full">Reason *<textarea name="reason" required /></label>
            <label className="hm-field is-full" style={{ display: 'flex', alignItems: 'center', gap: 8, flexDirection: 'row' }}><input name="parentVerified" type="checkbox" style={{ width: 16, minHeight: 16 }} /> Parent consent verified by phone/SMS</label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}

export function HostelVisitorsScreen({ data, updateData, toast }) {
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState(false)
  const rows = data.visitors.filter(v => !filter || v.status === filter)

  const checkOut = id => {
    updateData(d => ({ ...d, visitors: d.visitors.map(v => v.id === id ? { ...v, status: 'Checked Out', checkOut: nowTimeLabel() } : v) }))
    toast(`Visitor ${id} checked out.`, 'good')
  }

  const addVisitor = e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const student = data.residents.find(r => r.id === fd.get('studentId'))
    const id = makeId('VIS', data.visitors)
    updateData(d => ({
      ...d,
      visitors: [{
        id, visitorName: String(fd.get('visitorName')).trim(), relation: String(fd.get('relation')),
        phone: String(fd.get('phone')), studentName: student?.name || '—', rollNo: student?.rollNo || '—',
        blockId: student?.blockId || 'BLK-A', roomNo: student?.roomNo || '—', idProof: String(fd.get('idProof')),
        purpose: String(fd.get('purpose')), date: todayIso(), checkIn: nowTimeLabel(), checkOut: '', status: 'Inside',
      }, ...d.visitors],
    }))
    toast(`Logged visitor entry ${id}.`, 'good')
    setOpen(false)
  }

  return (
    <div className="hm-page">
      <PageHead
        eyebrow="DAILY OPERATIONS"
        title="Visitors Log"
        subtitle="Track parents, guardians, and authorized guests entering hostel premises with ID verification."
        actions={<button type="button" className="hm-btn hm-btn--primary" onClick={() => setOpen(true)}><ShieldCheck size={14} /> Log Visitor Entry</button>}
      />

      <div className="hm-tabs">
        {['', 'Inside', 'Checked Out'].map(st => (
          <button key={st || 'all'} type="button" className={`hm-tab${filter === st ? ' is-active' : ''}`} onClick={() => setFilter(st)}>
            {st || 'All Visitors'} <span className="hm-tab__count">{data.visitors.filter(v => !st || v.status === st).length}</span>
          </button>
        ))}
      </div>

      <div className="hm-panel">
        <div className="hm-table-wrap">
          <table className="hm-table">
            <thead><tr><th>Pass</th><th>Visitor</th><th>Visiting Student</th><th>ID Proof</th><th>Purpose</th><th>Date &amp; Times</th><th className="is-center">Status</th><th className="is-actions">Actions</th></tr></thead>
            <tbody>
              {rows.map(v => (
                <tr key={v.id}>
                  <td><span className="hm-code">{v.id}</span></td>
                  <td><div className="hm-cell-stack"><strong>{v.visitorName}</strong><small>{v.relation} · {v.phone}</small></div></td>
                  <td><div className="hm-cell-stack"><strong>{v.studentName}</strong><small>{v.rollNo} · {v.roomNo}</small></div></td>
                  <td>{v.idProof}</td>
                  <td>{v.purpose}</td>
                  <td><div className="hm-cell-stack"><strong>{formatDate(v.date)}</strong><small>In {v.checkIn} · Out {v.checkOut || '—'}</small></div></td>
                  <td className="is-center"><StatusPill tone={v.status === 'Inside' ? 'warn' : 'good'}>{v.status}</StatusPill></td>
                  <td className="is-actions">{v.status === 'Inside' && <button type="button" className="hm-btn hm-btn--sm hm-btn--primary" onClick={() => checkOut(v.id)}>Check Out</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <ViewDialog title="Log Visitor Entry" icon={ShieldCheck} onClose={() => setOpen(false)} showExport={false}
          footerContent={<><button type="button" className="hm-btn" onClick={() => setOpen(false)}>Cancel</button><button type="submit" form="hm-vis-form" className="hm-btn hm-btn--primary">Check In Visitor</button></>}>
          <form id="hm-vis-form" className="hm-form-grid" onSubmit={addVisitor}>
            <label className="hm-field">Visitor Name *<input name="visitorName" required /></label>
            <label className="hm-field">Relation<select name="relation"><option>Father</option><option>Mother</option><option>Guardian</option><option>Sibling</option><option>Official Guest</option></select></label>
            <label className="hm-field">Phone *<input name="phone" required defaultValue="+91 " /></label>
            <label className="hm-field">ID Proof *<input name="idProof" required placeholder="e.g. Aadhaar (XXXX-1234)" /></label>
            <label className="hm-field is-full">Visiting Student<select name="studentId">{data.residents.filter(r => r.status !== 'Checked Out').map(r => <option key={r.id} value={r.id}>{r.name} ({r.rollNo} · {r.roomNo})</option>)}</select></label>
            <label className="hm-field is-full">Purpose *<input name="purpose" required placeholder="e.g. Dropping clothes / Fee discussion" /></label>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}
