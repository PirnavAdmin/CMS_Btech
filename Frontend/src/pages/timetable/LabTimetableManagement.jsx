import { Fragment, useMemo, useState } from 'react'
import { FiBookOpen, FiCheckCircle, FiClock, FiGrid, FiLayers, FiPlus, FiUsers } from 'react-icons/fi'
import readXlsxFile from 'read-excel-file/browser'
import DashboardLayout from '../../layouts/DashboardLayout'
import { exportToExcelXml } from '../../utils/exportUtils'
import { demoLabTimetables, demoLabTimeSlots, labMinutes, labSessionConflict, labWeekdays } from './labTimetableMockData'
import './LabTimetableManagement.css'

const blank = { academicYear: '2026–27', program: 'B.Tech', department: '', branch: '', semester: '', subjectCode: '', subjectName: '', labName: '', labNumber: '', roomNumber: '', facultyName: '', instructorName: '', batch: '', section: '', studentCount: 1, capacity: 30, dayOfWeek: 'Monday', sessionNumber: 1, startTime: '09:00', endTime: '11:00', sessionType: 'Regular', requirements: '', remarks: '', status: 'Active' }
const formFields = [
  ['academicYear','Academic Year','text','academic'],['program','Program','select','academic'],['department','Department','text','academic'],['branch','Branch','text','academic'],['semester','Semester','text','academic'],['subjectName','Subject','text','academic'],['subjectCode','Subject Code','text','academic'],
  ['labName','Laboratory Name','text','lab'],['labNumber','Lab Number','text','lab'],['roomNumber','Lab Room','text','lab'],['facultyName','Faculty Name','text','lab'],['instructorName','Lab Instructor','text','lab'],['batch','Batch','text','lab'],['section','Section','text','lab'],['studentCount','Number of Students','number','lab'],['capacity','Lab Capacity','number','lab'],
  ['dayOfWeek','Day','select','schedule'],['sessionNumber','Session Number','number','schedule'],['startTime','Start Time','time','schedule'],['endTime','End Time','time','schedule'],['duration','Duration','computed','schedule'],['sessionType','Session Type','select','schedule'],
  ['requirements','Equipment Required','textarea','additional'],['remarks','Remarks','textarea','additional'],['status','Status','select','additional'],
]
const filtersDefault = { academicYear:'', program:'', department:'', branch:'', semester:'', labName:'', facultyName:'', dayOfWeek:'', batch:'' }
const same = (left, right) => String(left ?? '').trim().toLowerCase() === String(right ?? '').trim().toLowerCase()
const duration = row => Math.max(0, labMinutes(row.endTime) - labMinutes(row.startTime))
const hue = value => [...String(value || 'Lab')].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 0)
function readCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  const split = line => { const cells=[]; let cell='', quoted=false; for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'&&line[i+1]==='"'&&quoted){cell+='"';i++}else if(char==='"')quoted=!quoted;else if(char===','&&!quoted){cells.push(cell);cell=''}else cell+=char}cells.push(cell);return cells }
  const headers = split(lines[0] || '').map(value => value.trim())
  return lines.slice(1).map(line => Object.fromEntries(split(line).map((value,index) => [headers[index],value.trim()])))
}

function Field({ item, value, onChange }) {
  const [key, label, type] = item
  if (type === 'computed') return <label className="labtt-field"><span>{label}</span><output>{duration({ startTime: value.startTime, endTime: value.endTime })} minutes</output></label>
  if (type === 'textarea') return <label className="labtt-field labtt-field--wide"><span>{label}</span><textarea rows="3" value={value[key]} onChange={event => onChange(key,event.target.value)} /></label>
  if (type === 'select') {
    const options = key === 'program' ? ['B.Tech','Degree'] : key === 'dayOfWeek' ? labWeekdays : key === 'sessionType' ? ['Regular','Extra','Makeup'] : ['Active','Pending','Inactive']
    return <label className="labtt-field"><span>{label}<i> *</i></span><select required value={value[key]} onChange={event => onChange(key,event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select></label>
  }
  return <label className="labtt-field"><span>{label}{['remarks','requirements'].includes(key) ? '' : <i> *</i>}</span><input required={!['remarks','requirements'].includes(key)} type={type} min={type === 'number' ? 1 : undefined} value={value[key]} onChange={event => onChange(key,event.target.value)} /></label>
}

export default function LabTimetableManagement() {
  const [rows,setRows] = useState(demoLabTimetables.map(row => ({ ...row })))
  const [form,setForm] = useState(blank); const [editing,setEditing] = useState(''); const [modal,setModal] = useState(false); const [detail,setDetail] = useState(null)
  const [error,setError] = useState(''); const [notice,setNotice] = useState(''); const [search,setSearch] = useState('')
  const [view,setView] = useState('Week'); const [selectedDay,setSelectedDay] = useState(labWeekdays[(new Date().getDay()+6)%7] || 'Monday')
  const [draftFilters,setDraftFilters] = useState(filtersDefault); const [filters,setFilters] = useState(filtersDefault); const [bulkRows,setBulkRows] = useState([]); const [bulkError,setBulkError] = useState('')
  const filtered = useMemo(() => rows.filter(row => Object.entries(filters).every(([key,value]) => !value || String(row[key] ?? '').toLowerCase().includes(value.toLowerCase())) && (!search || Object.values(row).some(value => String(value ?? '').toLowerCase().includes(search.toLowerCase())))),[rows,filters,search])
  const stats = [
    { label:'Total Laboratories', value:new Set(rows.map(row => row.labName)).size, icon:<FiGrid /> },
    { label:'Total Lab Subjects', value:new Set(rows.map(row => row.subjectName)).size, icon:<FiBookOpen /> },
    { label:'Total Lab Sessions', value:rows.length, icon:<FiClock /> },
    { label:'Total Faculty', value:new Set(rows.map(row => row.facultyName)).size, icon:<FiUsers /> },
    { label:'Total Batches', value:new Set(rows.map(row => `${row.batch} · ${row.section}`)).size, icon:<FiLayers /> },
    { label:'Pending Lab Sessions', value:rows.filter(row => row.status === 'Pending').length, icon:<FiCheckCircle /> },
  ]
  const setValue = (key,value) => setForm(previous => ({ ...previous,[key]:value }))
  const openCreate = () => { setEditing(''); setForm({ ...blank }); setError(''); setModal(true) }
  const openEdit = row => { setEditing(row.id); setForm({ ...blank,...row }); setError(''); setDetail(null); setModal(true) }
  const save = event => {
    event.preventDefault(); setError(''); setNotice('')
    if (labMinutes(form.endTime) <= labMinutes(form.startTime)) return setError('End time must be later than start time.')
    if (Number(form.studentCount) < 1 || Number(form.capacity) < 1) return setError('Student count and lab capacity must be at least one.')
    const conflict = labSessionConflict(form,rows,editing)
    if (conflict) return setError(conflict)
    const record = { ...form,id:editing || `local-${Date.now()}`,studentCount:Number(form.studentCount),capacity:Number(form.capacity) }
    setRows(previous => editing ? previous.map(row => row.id === editing ? record : row) : [...previous,record])
    setModal(false); setEditing(''); setNotice(editing ? 'Lab session updated in this demo.' : 'Lab session added to this demo.')
  }
  const remove = row => { if (!window.confirm(`Delete ${row.subjectName} from this demo timetable?`)) return; setRows(previous => previous.filter(item => item.id !== row.id)); setNotice('Lab session removed from this demo.') }
  const importBulk = async file => {
    setBulkRows([]); setBulkError('')
    try {
      const parsed = /\.xlsx$/i.test(file.name) ? await readXlsxFile(file,{sheet:1}) : readCsv(await file.text())
      const records = Array.isArray(parsed[0]) ? parsed.slice(1).filter(row => row.some(Boolean)).map(row => Object.fromEntries(parsed[0].map((key,index) => [String(key).trim(),String(row[index] ?? '').trim()]))) : parsed
      const normalized = records.map((row,index) => ({ ...blank,...row,studentCount:Number(row.studentCount || 1),capacity:Number(row.capacity || 30),_row:index+2 })).filter(row => row.subjectName || row.labName)
      if (!normalized.length) throw new Error('No data rows found. Use the exported CSV headers as a template.')
      setBulkRows(normalized)
    } catch (reason) { setBulkError(reason.message || 'The selected file could not be read.') }
  }
  const confirmBulk = () => {
    const staged=[]
    for (const row of bulkRows) {
      const required = ['academicYear','program','department','branch','semester','subjectCode','subjectName','labName','labNumber','roomNumber','facultyName','instructorName','batch','section','dayOfWeek','sessionNumber','startTime','endTime','sessionType']
      if (required.some(key => !String(row[key] ?? '').trim())) { setBulkError(`Row ${row._row}: complete all required academic, lab, and timetable fields.`); return }
      if (labMinutes(row.endTime) <= labMinutes(row.startTime)) { setBulkError(`Row ${row._row}: end time must be later than start time.`); return }
      const conflict = labSessionConflict(row,[...rows,...staged])
      if (conflict) { setBulkError(`Row ${row._row}: ${conflict}`); return }
      staged.push({ ...row,id:`local-${Date.now()}-${row._row}`,studentCount:Number(row.studentCount),capacity:Number(row.capacity) })
    }
    setRows(previous => [...previous,...staged]); setBulkRows([]); setBulkError(''); setNotice(`${staged.length} sessions added to this demo.`)
  }
  const handleBulkFile = event => { const file=event.target.files?.[0]; event.target.value=''; if(file) importBulk(file) }
  const dayRows = day => filtered.filter(row => row.dayOfWeek === day).sort((a,b) => labMinutes(a.startTime)-labMinutes(b.startTime))
  const rowActions = row => <div className="labtt-actions-inline"><button onClick={() => setDetail(row)}>View</button><button onClick={() => openEdit(row)}>Edit</button><button onClick={() => remove(row)}>Delete</button></div>
  const sessionCard = row => <article className="labtt-session" style={{'--lab-hue':hue(row.labName)}} key={row.id}><b>Session {row.sessionNumber} · {row.startTime}–{row.endTime} · {duration(row)} min</b><strong>{row.subjectName}</strong><span>{row.labName} · {row.roomNumber}</span><small>{row.facultyName} · {row.batch} / {row.section}</small>{rowActions(row)}</article>
  const schedule = (day,slot) => dayRows(day).filter(row => labMinutes(row.startTime) >= labMinutes(slot) && labMinutes(row.startTime) < labMinutes(slot)+60)
  return <DashboardLayout><main className="labtt-page">
    <header className="labtt-header"><div><span className="labtt-eyebrow">ACADEMIC SCHEDULING · DEMO DATA</span><h1>Lab Timetable Management</h1><p>Plan laboratory sessions, manage batches and review weekly lab schedules.</p></div><div className="labtt-actions"><button onClick={() => { try { exportToExcelXml({ rows:filtered, columns:formFields.filter(([key])=>key!=='duration').map(([key,label])=>({label,value:key})), filename:'lab-timetable', title:'Lab Timetable' }) } catch(reason) { setError(reason.message) } }}>Export Excel</button><button onClick={() => window.print()}>Export PDF</button><label className="labtt-bulk-button">Bulk Add<input type="file" accept=".csv,.xlsx" onChange={handleBulkFile}/></label><button className="primary" onClick={openCreate}><FiPlus /> Add Lab Timetable</button></div></header>
    <div className="labtt-demo-note" role="note">Demo mode: changes are held in page state only and are not saved to the server.</div>
    {error && <div className="labtt-alert error" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}{notice && <div className="labtt-alert success" role="status">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    {bulkError && <div className="labtt-alert error" role="alert">{bulkError}<button onClick={() => setBulkError('')}>Dismiss</button></div>}
    {bulkRows.length > 0 && <section className="labtt-card"><div className="labtt-section-head"><div><h2>Bulk add preview</h2><p>{bulkRows.length} sessions ready for local validation</p></div><div><button onClick={() => setBulkRows([])}>Cancel</button><button className="primary" onClick={confirmBulk}>Add All</button></div></div><div className="labtt-table-wrap"><table><thead><tr><th>Row</th><th>Day</th><th>Time</th><th>Lab</th><th>Subject</th><th>Faculty</th><th>Batch / Section</th></tr></thead><tbody>{bulkRows.map(row=><tr key={row._row}><td>{row._row}</td><td>{row.dayOfWeek}</td><td>{row.startTime}–{row.endTime}</td><td>{row.labName}</td><td>{row.subjectName}</td><td>{row.facultyName}</td><td>{row.batch} / {row.section}</td></tr>)}</tbody></table></div></section>}
    <section className="labtt-stats">{stats.map(item=><article key={item.label}><span className="labtt-stat-icon">{item.icon}</span><span>{item.label}</span><strong>{item.value}</strong></article>)}</section>
    <section className="labtt-card"><div className="labtt-section-head"><div><h2>Search &amp; Filters</h2><p>Refine the lab schedule by academic and session details.</p></div></div><div className="labtt-filters"><label className="wide">Search<input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Subject, laboratory, faculty or batch" /></label>{Object.keys(filtersDefault).map(key=><label key={key}>{key === 'dayOfWeek' ? 'Day of Week' : key.replace(/[A-Z]/g,char=>` ${char}`).replace(/^./,char=>char.toUpperCase())}{key === 'program' || key === 'dayOfWeek' ? <select value={draftFilters[key]} onChange={event=>setDraftFilters(previous=>({...previous,[key]:event.target.value}))}><option value="">All</option>{(key === 'program' ? ['B.Tech','Degree'] : labWeekdays).map(value=><option key={value}>{value}</option>)}</select> : <input value={draftFilters[key]} onChange={event=>setDraftFilters(previous=>({...previous,[key]:event.target.value}))} placeholder="All" />}</label>)}</div><div className="labtt-filter-actions"><button onClick={()=>setFilters({...draftFilters})}>Apply Filters</button><button onClick={()=>{setFilters(filtersDefault);setDraftFilters(filtersDefault);setSearch('')}}>Reset</button></div></section>
    <section className="labtt-card"><div className="labtt-section-head labtt-schedule-head"><div><h2>Weekly Lab Timetable</h2><p>{filtered.length} sessions in the current view</p></div><nav aria-label="Lab timetable view">{['Day','Week','List'].map(item=><button className={view===item?'selected':''} key={item} onClick={()=>setView(item)}>{item} View</button>)}</nav></div>
      {view === 'Day' && <label className="labtt-day-picker">Select day<select value={selectedDay} onChange={event=>setSelectedDay(event.target.value)}>{labWeekdays.map(day=><option key={day}>{day}</option>)}</select></label>}
      {!filtered.length ? <div className="labtt-state">No lab sessions match these filters. Use “Add Lab Timetable” to create one.</div> : view === 'Week' ? <div className="labtt-calendar-wrap"><div className="labtt-calendar"><div className="labtt-calendar-corner">Time</div>{labWeekdays.map(day=><div className="labtt-calendar-day" key={day}>{day}</div>)}{demoLabTimeSlots.map(slot=><Fragment key={slot}><div className="labtt-time-slot">{slot}</div>{labWeekdays.map(day=><div className="labtt-calendar-cell" key={`${day}-${slot}`}>{schedule(day,slot).map(sessionCard)}</div>)}</Fragment>)}</div></div> : view === 'Day' ? <div className="labtt-day-view">{dayRows(selectedDay).length ? dayRows(selectedDay).map(sessionCard) : <p className="labtt-state">No sessions on {selectedDay}.</p>}</div> : <div className="labtt-table-wrap"><table><thead><tr>{['Day','Session #','Time','Duration','Subject','Lab / Room','Faculty / Instructor','Batch / Section','Students','Session Type','Status','Actions'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td>{row.dayOfWeek}</td><td>{row.sessionNumber}</td><td>{row.startTime}–{row.endTime}</td><td>{duration(row)} min</td><td>{row.subjectName}<small>{row.subjectCode}</small></td><td>{row.labName}<small>{row.roomNumber}</small></td><td>{row.facultyName}<small>{row.instructorName}</small></td><td>{row.batch}<small>{row.section}</small></td><td>{row.studentCount} / {row.capacity}</td><td>{row.sessionType}</td><td>{row.status}</td><td>{rowActions(row)}</td></tr>)}</tbody></table></div>}
    </section>
    {modal && <div className="labtt-backdrop" onMouseDown={event=>event.target===event.currentTarget&&setModal(false)}><section className="labtt-modal" role="dialog" aria-modal="true" aria-labelledby="labtt-form-title"><header><div><h2 id="labtt-form-title">{editing?'Edit':'Add'} Lab Timetable</h2><p>Enter the academic, laboratory and scheduling details.</p></div><button onClick={()=>setModal(false)} aria-label="Close">×</button></header><form onSubmit={save}>{error && <div className="labtt-alert error" role="alert">{error}</div>}{['academic','lab','schedule','additional'].map(group=><fieldset className="labtt-form-section" key={group}><legend>{group === 'academic' ? 'Academic Information' : group === 'lab' ? 'Laboratory Information' : group === 'schedule' ? 'Timetable Information' : 'Additional Information'}</legend><div className="labtt-form-grid">{formFields.filter(item=>item[3]===group).map(item=><Field key={item[0]} item={item} value={form} onChange={setValue} />)}</div></fieldset>)}<footer><button type="button" onClick={()=>setModal(false)}>Cancel</button><button className="primary">Save Lab Timetable</button></footer></form></section></div>}
    {detail && <div className="labtt-backdrop" onMouseDown={event=>event.target===event.currentTarget&&setDetail(null)}><section className="labtt-modal labtt-detail" role="dialog" aria-modal="true" aria-labelledby="labtt-detail-title"><header><div><h2 id="labtt-detail-title">Lab Session Details</h2><p>{detail.subjectName} · {detail.dayOfWeek}, {detail.startTime}–{detail.endTime}</p></div><button onClick={()=>setDetail(null)} aria-label="Close">×</button></header><dl>{formFields.filter(item=>item[0]!=='duration').map(([key,label])=><div key={key}><dt>{label}</dt><dd>{detail[key] || '—'}</dd></div>)}<div><dt>Duration</dt><dd>{duration(detail)} minutes</dd></div></dl><footer><button onClick={()=>setDetail(null)}>Close</button><button className="primary" onClick={()=>openEdit(detail)}>Edit</button></footer></section></div>}
  </main></DashboardLayout>
}
