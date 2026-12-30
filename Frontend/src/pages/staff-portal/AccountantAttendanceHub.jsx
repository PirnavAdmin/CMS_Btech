import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarCheck2, CalendarDays, CheckCircle2, CircleHelp, ClipboardList, FileText, Plus, X } from 'lucide-react'
import { accountantApi } from './accountantApi.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { PayslipSection } from './StaffAttendanceLeave.jsx'
import './accountant-attendance-hub.css'

const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
const prettyDate = value => value ? new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'2-digit',month:'short',year:'numeric'}).format(new Date(`${String(value).slice(0,10)}T12:00:00`)) : '\u2014'
const timeText = value => {
  if (value === null || value === undefined || value === '') return '\u2014'
  const raw = String(value)
  const time = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/.exec(raw)
  if (time) {
    const hour = Number(time[1])
    if (hour > 23) return '\u2014'
    return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(2000, 0, 1, hour, Number(time[2])))
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '\u2014' : new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).format(date)
}
const recordsFrom = response => Array.isArray(response) ? response : (response?.records || response?.attendanceRecords || response?.items || [])
const first = (row,...keys) => keys.map(key=>row?.[key]).find(value=>value!==undefined&&value!==null)

export default function AccountantAttendanceHub({ rights = {} }) {
  const [view,setView]=useState('attendance'), [month,setMonth]=useState('')
  const [attendance,setAttendance]=useState(null), [requests,setRequests]=useState([]), [balances,setBalances]=useState([]), [types,setTypes]=useState([])
  const [loading,setLoading]=useState(true), [busy,setBusy]=useState(false), [error,setError]=useState(''), [success,setSuccess]=useState('')
  const [showForm,setShowForm]=useState(false), [form,setForm]=useState({from:'',to:'',reason:'',balance:''})
  const loadSequence=useRef(0)
  const reload = async () => {
    const sequence=++loadSequence.current
    setLoading(true); setError('')
    if (isPortalPreview()) {
      const today = todayKey()
      const currentMonth = today.slice(0, 7)
      setAttendance({ today, employee: { facultyId: 8801, fullName: 'Manisha Rao' }, canPunchToday: false, records: [
        { attendanceId: 88001, attendanceDate: `${currentMonth}-03`, status: 'PRESENT', checkIn: '08:42', checkOut: '17:10' },
        { attendanceId: 88002, attendanceDate: `${currentMonth}-04`, status: 'PRESENT', checkIn: '08:37', checkOut: '17:05' },
        { attendanceId: 88003, attendanceDate: `${currentMonth}-05`, status: 'LATE', checkIn: '09:14', checkOut: '17:02' },
        { attendanceId: 88004, attendanceDate: today, status: 'PRESENT', checkIn: '08:40', checkOut: null },
      ] })
      setRequests([{ id: 88101, leaveRequestId: 88101, leaveTypeId: 1, leaveTypeName: 'Casual Leave', fromDate: `${currentMonth}-15`, toDate: `${currentMonth}-16`, days: 2, status: 'PENDING', reason: 'Personal leave' }])
      setBalances([{ policyId: 1, leaveTypeId: 1, leaveTypeName: 'Casual Leave', entitlement: 12, used: 3, pending: 2 }, { policyId: 1, leaveTypeId: 2, leaveTypeName: 'Sick Leave', entitlement: 10, used: 1, pending: 0 }])
      setTypes([{ leaveTypeId: 1, name: 'Casual Leave' }, { leaveTypeId: 2, name: 'Sick Leave' }])
      setLoading(false)
      return
    }
    try {
      const [attendanceResult, requestResult, balanceResult, typeResult] = await Promise.allSettled([
        accountantApi.attendanceSelf(month), accountantApi.leaveRequests(), accountantApi.leaveBalances(), accountantApi.leaveTypes(),
      ])
      if(sequence!==loadSequence.current)return
      setAttendance(attendanceResult.status==='fulfilled'?attendanceResult.value:null)
      setRequests(requestResult.status==='fulfilled'?requestResult.value:[])
      setBalances(balanceResult.status==='fulfilled'?balanceResult.value:[])
      setTypes(typeResult.status==='fulfilled'?typeResult.value:[])
      const failures=[['Attendance',attendanceResult],['Leave requests',requestResult],['Leave balances',balanceResult],['Leave types',typeResult]]
        .filter(([,result])=>result.status==='rejected')
        .map(([label,result])=>`${label}: ${result.reason?.message||'request failed'}${result.reason?.status?` (HTTP ${result.reason.status})`:''}`)
      if(failures.length)setError(`Some staff data could not be loaded. ${failures.join('; ')}`)
    } catch (e) { if(sequence===loadSequence.current)setError(e?.message || 'Attendance and leave data could not be loaded.') }
    finally { if(sequence===loadSequence.current)setLoading(false) }
  }
  useEffect(()=>{ reload() },[month])
  const attendanceRows=useMemo(()=>recordsFrom(attendance).slice().sort((a,b)=>String(first(b,'attendanceDate','date')).localeCompare(String(first(a,'attendanceDate','date')))),[attendance])
  // The API includes today's row even when the requested history month differs.
  const collegeDate = attendance?.today?.slice(0,10) || todayKey()
  const historyMonth = month || collegeDate.slice(0,7)
  const facultyId = Number(attendance?.employee?.facultyId ?? attendance?.facultyId)
  const mapped = Number.isSafeInteger(facultyId) && facultyId > 0
  const today=attendanceRows.find(row=>String(first(row,'attendanceDate','date')||'').slice(0,10)===collegeDate)
  const todayStatus = !attendance ? 'Attendance unavailable' : !today ? 'No attendance record'
    : String(first(today,'status','Status') || 'Attendance recorded').replaceAll('_',' ').toLowerCase()
        .replace(/\b\w/g, letter => letter.toUpperCase())
  const usableBalances=balances.filter(row=>String(first(row,'policyId','PolicyId')||'').trim()&&String(first(row,'leaveTypeId','typeId','LeaveTypeId')||'').trim())
  const selectedBalance=usableBalances.find(row=>String(first(row,'leaveTypeId','typeId','LeaveTypeId'))===String(form.balance))
  const applyLeave=async event=>{
    event.preventDefault(); setError(''); setSuccess('')
    if(!mapped||!selectedBalance||!form.from||!form.to||form.to<form.from||!form.reason.trim()){setError('Select an available leave type, valid dates, and enter a reason.');return}
    setBusy(true)
    if(isPortalPreview()) {
      const days = Math.floor((new Date(`${form.to}T12:00:00`) - new Date(`${form.from}T12:00:00`)) / 86400000) + 1
      setRequests(rows => [{ id: 88100 + rows.length + 1, leaveRequestId: 88100 + rows.length + 1, leaveTypeId: Number(form.balance), leaveTypeName: selectedBalance.leaveTypeName, fromDate: form.from, toDate: form.to, days, status: 'PENDING', reason: form.reason.trim() }, ...rows])
      setShowForm(false); setForm({from:'',to:'',reason:'',balance:''}); setSuccess('Sample leave request added in this preview.'); setBusy(false); return
    }
    try { await accountantApi.createLeaveRequest({ facultyId, policyId:String(first(selectedBalance,'policyId','PolicyId')), leaveTypeId:String(first(selectedBalance,'leaveTypeId','typeId','LeaveTypeId')), fromDate:form.from, toDate:form.to, days:0, appliedOn:collegeDate, reason:form.reason.trim() }); setShowForm(false); setForm({from:'',to:'',reason:'',balance:''}); setSuccess('Leave request submitted.'); await reload() }
    catch(e){setError(e?.message||'Leave request could not be submitted.')} finally{setBusy(false)}
  }
  const punch=async kind=>{if (!(kind==='in'?rights.checkIn:rights.checkOut)) return;setBusy(true);setError('');setSuccess('');try{if(kind==='in')await accountantApi.attendanceCheckIn();else await accountantApi.attendanceCheckOut();setSuccess(kind==='in'?'Check-in recorded.':'Check-out recorded.');await reload()}catch(e){setError(e?.message||'Attendance could not be updated.')}finally{setBusy(false)}}
  const cancel=async row=>{const id=Number(first(row,'id','leaveRequestId','requestId'));if(!Number.isSafeInteger(id)||id<=0){setError('The API response did not include a valid leave request ID.');return}if(isPortalPreview()){setRequests(items=>items.map(item=>Number(first(item,'id','leaveRequestId','requestId'))===id?{...item,status:'CANCELLED'}:item));setSuccess('Sample leave request cancelled in this preview.');return}setBusy(true);setError('');setSuccess('');try{await accountantApi.cancelLeaveRequest(id);setSuccess('Leave request cancelled.');await reload()}catch(e){setError(e?.message||'Leave request could not be cancelled.')}finally{setBusy(false)}}
  const currentMonth=attendanceRows.filter(row=>String(first(row,'attendanceDate','date')||'').startsWith(historyMonth))
  const present=currentMonth.filter(row=>/present|late/i.test(String(first(row,'status','Status')||''))).length
  return <main className="acct-attendance-hub">
    <header className="acct-attendance-heading"><div><p>STAFF ACCOUNTANT &middot; STAFF WORKSPACE</p><h1>Attendance & Leave</h1><span>Attendance records and leave requests for your signed-in employee profile.</span></div><span className="acct-attendance-demo">LIVE DATA</span></header>
    <div className="acct-attendance-banner"><CircleHelp size={15}/> Requests use the college-scoped self-service APIs. Attendance requires a linked faculty record. Applying for leave also requires an active policy and entitlement.</div>
    {success&&<div className="acct-attendance-message" role="status"><CheckCircle2 size={15}/>{success}<button type="button" onClick={()=>setSuccess('')} aria-label="Dismiss"><X size={15}/></button></div>}
    {error&&<div className="acct-attendance-banner" role="alert">{error}<button type="button" onClick={reload}>Retry</button></div>}
    <div className="acct-attendance-switch" role="tablist" aria-label="Attendance, leave and payslip workspace"><button type="button" role="tab" aria-selected={view==='attendance'} className={view==='attendance'?'is-active':''} onClick={()=>setView('attendance')}><CalendarCheck2 size={16}/>Attendance</button><button type="button" role="tab" aria-selected={view==='leave'} className={view==='leave'?'is-active':''} onClick={()=>setView('leave')}><ClipboardList size={16}/>Leave</button><button type="button" role="tab" aria-selected={view==='payslip'} className={view==='payslip'?'is-active':''} onClick={()=>setView('payslip')}><FileText size={16}/>Payslip</button></div>
    {loading&&view!=='payslip'&&<div className="acct-attendance-card" role="status">Loading attendance and leave records&hellip;</div>}
    {view==='payslip'&&<PayslipSection facultyId={facultyId} />}
    {!loading&&view==='attendance'&&<><section className="acct-attendance-punch"><div><small>{attendance?.employee?.fullName||attendance?.employee?.name||'Signed-in employee'}</small><h2>Today &mdash; {todayStatus}</h2><span>Check-in {timeText(first(today,'checkIn','checkInTime'))} &middot; Check-out {timeText(first(today,'checkOut','checkOutTime'))}</span></div><div className="acct-attendance-buttons"><button type="button" disabled={!rights.checkIn||busy||attendance?.canPunchToday!==true||!!first(today,'checkIn','checkInTime')} onClick={()=>punch('in')}>Check in</button><button type="button" disabled={!rights.checkOut||busy||attendance?.canPunchToday!==true||!first(today,'checkIn','checkInTime')||!!first(today,'checkOut','checkOutTime')} onClick={()=>punch('out')}>Check out</button></div></section><div className="acct-attendance-stats"><article><span>Days recorded</span><strong>{error.includes('Attendance:')?'—':currentMonth.length}</strong></article><article><span>Present / late</span><strong>{error.includes('Attendance:')?'—':present}</strong></article><article><span>Month</span><strong>{historyMonth}</strong></article><article><span>Leave balances</span><strong>{error.includes('Leave balances:')?'—':balances.length}</strong></article></div><section className="acct-attendance-card"><header><h2><CalendarDays size={16}/>Attendance history</h2><input aria-label="Attendance month" type="month" value={historyMonth} onChange={e=>setMonth(e.target.value)}/></header>{currentMonth.length?<PaginatedTableRows rows={currentMonth} recordLabel="attendance records"><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead><tbody>{currentMonth.map((row,i)=><tr key={first(row,'attendanceId','id')||i}><td>{prettyDate(first(row,'attendanceDate','date'))}</td><td>{first(row,'status','Status')||'\u2014'}</td><td>{timeText(first(row,'checkIn','checkInTime'))}</td><td>{timeText(first(row,'checkOut','checkOutTime'))}</td></tr>)}</tbody></table></div></PaginatedTableRows>:<p>{error.includes('Attendance:')?'Attendance records could not be loaded.':'No attendance records were returned for this month.'}</p>}</section></>}
    {!loading&&view==='leave'&&<><section className="acct-attendance-card"><header><h2>Leave balances</h2><button type="button" onClick={()=>setShowForm(v=>!v)} disabled={!mapped||!usableBalances.length}><Plus size={15}/>Apply for leave</button></header>{balances.length?<div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Leave type</th><th>Entitlement</th><th>Used</th><th>Pending</th><th>Available</th></tr></thead><tbody>{balances.map((row,i)=>{const ent=Number(first(row,'entitlement','totalDays')||0),used=Number(first(row,'used','usedDays')||0),pending=Number(first(row,'pending','pendingDays')||0);return <tr key={first(row,'leaveTypeId','typeId')||i}><td>{first(row,'leaveTypeName','typeName','name')||'Leave'}</td><td>{ent}</td><td>{used}</td><td>{pending}</td><td>{Math.max(0,ent-used-pending)}</td></tr>})}</tbody></table></div>:<p>{error.includes('Leave balances:')?'Leave balances could not be loaded.':'No leave balances are available for this employee.'}</p>}</section>{showForm&&<form className="acct-attendance-card acct-leave-form" onSubmit={applyLeave}><h2>Apply for leave</h2><label>Leave type<select required value={form.balance} onChange={e=>setForm({...form,balance:e.target.value})}><option value="">Select a leave type</option>{usableBalances.map((row,i)=>{const typeId=first(row,'leaveTypeId','typeId','LeaveTypeId');const type=types.find(item=>String(first(item,'leaveTypeId','id','typeId'))===String(typeId));return <option key={typeId||i} value={typeId}>{first(type||row,'name','typeName','leaveTypeName')||`Leave type ${typeId}`}</option>})}</select></label><label>From<input required type="date" value={form.from} onChange={e=>setForm({...form,from:e.target.value})}/></label><label>To<input required type="date" min={form.from||undefined} value={form.to} onChange={e=>setForm({...form,to:e.target.value})}/></label><label>Reason<textarea required maxLength={1000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="e.g. Personal leave"/></label><button type="submit" disabled={busy||!mapped||!selectedBalance}>{busy?'Submitting\u2026':'Submit request'}</button></form>}<section className="acct-attendance-card"><header><h2>Leave requests</h2></header>{requests.length?<PaginatedTableRows rows={requests} recordLabel="leave requests"><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Status</th><th/></tr></thead><tbody>{requests.map((row,i)=>{const id=first(row,'id','leaveRequestId','requestId');const status=String(first(row,'status','Status')||'');return <tr key={id||i}><td>{first(row,'leaveTypeName','typeName','leaveType')||'\u2014'}</td><td>{prettyDate(first(row,'fromDate','from'))} &ndash; {prettyDate(first(row,'toDate','to'))}</td><td>{first(row,'days','numberOfDays')??'\u2014'}</td><td>{status}</td><td>{/pending/i.test(status)&&<button type="button" disabled={busy} onClick={()=>cancel(row)}>Cancel</button>}</td></tr>})}</tbody></table></div></PaginatedTableRows>:<p>{error.includes('Leave requests:')?'Leave requests could not be loaded.':'No leave requests were returned.'}</p>}</section></>}
  </main>
}
