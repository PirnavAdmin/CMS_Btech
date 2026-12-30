import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { accountingApi as api } from '../../api/apiEndpoints.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'

export const workflows = {
  'asset-register': ['Asset','Depreciation','Disposal'],
  'tax-compliance': ['Tax','Transaction','Deadline'],
  reconciliation: ['Bank','Deposit','Statement','Match','Unmatch','Reverse'],
  cashbook: ['Bank','Deposit'],
  expenses: ['Expense','Payment'],
  'staff-claims': ['Claim','Payment'],
  'funds-grants': ['Grant','Release','Utilization'],
  'utilization-certificates': ['Grant','Release','Utilization'],
  documents: ['Documents'],
}
const fields = {
  Asset: ['category','location','department','custodian','amount','reference','life','residual'],
  Depreciation: ['parent','period','debit','credit'], Disposal: ['parent','reference'],
  Tax: ['category','reference','rate','end'], Transaction: ['parent','amount','reference'], Deadline: ['parent','reference'],
  Bank: ['link'], Deposit: ['parent','credit','period','amount'], Statement: ['parent','amount','category'],
  Unmatch: ['parent','reference'], Match: ['parent','link'], Reverse: ['parent','period'],
  Expense: ['link','amount'], Claim: ['link','amount'], Payment: ['parent','amount','period','debit','credit','category'],
  Grant: ['link','amount','reference'], Release: ['parent','amount','reference'], Utilization: ['parent','link','amount','reference'],
}
const parents = { Depreciation:['Asset'], Disposal:['Asset'], Transaction:['Tax'], Deadline:['Tax'],
  Deposit:['Bank'],Statement:['Bank'],Unmatch:['Match'],Match:['Statement'],Reverse:['Deposit'],Payment:['Claim','Expense'],
  Release:['Grant'],Utilization:['Grant'] }
const links = { Bank:'Bank ledger account', Match:'Posted journal ID', Expense:'Expense request ID',
  Claim:'Staff claim ID', Grant:'Funding source', Utilization:'Posted payment' }
const numeric = new Set(['life','amount','residual','rate','period','parent','link','debit','credit'])
const labels = { code:'Code / unique reference',description:'Name or description',date:'Date',end:'Effective through',
  category:'Category',reference:'Supporting reference',parent:'Approved source',period:'Open fiscal period',
  debit:'Debit account',credit:'Credit account',life:'Useful life in equal periods',residual:'Residual value',amount:'Amount',
  rate:'Configured rate (%)',location:'Location',department:'Department',custodian:'Custodian' }
const specific = { Asset:{date:'Acquisition date',amount:'Acquisition cost',reference:'Depreciation policy'},
  Deadline:{date:'Filing deadline'}, Tax:{category:'Classification (GST, TDS or other)',reference:'Applicability',date:'Effective from'},
  Statement:{category:'Direction'},Payment:{category:'Cash flow'},Deposit:{code:'Deposit reference'} }
function workflowExample(screen, kind, field) {
  if (kind === 'Tax' && field === 'code') return 'e.g. 36ABCDE1234F1Z5'
  if (screen === 'tax-compliance' && kind === 'Transaction' && field === 'amount') return 'e.g. Enter TDS amount'
  if (screen === 'tax-compliance' && ['Tax', 'Transaction'].includes(kind) && field === 'reference') return 'e.g. CH2026001'
  if (screen === 'reconciliation' && kind === 'Statement' && field === 'code') return 'e.g. TXN20261230'
  if (screen === 'reconciliation' && field === 'reference') return 'e.g. BANK123456'
  if (screen === 'cashbook' && kind === 'Deposit' && field === 'code') return 'e.g. TXN123456'
  if (screen === 'cashbook' && kind === 'Deposit' && field === 'amount') return 'e.g. 50000'
  if (field === 'description') return screen === 'cashbook' ? 'e.g. College fee deposit' : 'e.g. Laboratory equipment purchase'
  if (field === 'amount') return 'e.g. 15000'
  if (field === 'reference') return 'e.g. INV2026001'
  if (field === 'code') return 'e.g. FIN2026001'
  if (field === 'rate') return 'e.g. 18'
  if (field === 'life') return 'e.g. 60'
  if (field === 'residual') return 'e.g. 5000'
  return undefined
}
const money = n => n.toFixed(2)
const save = (data,name) => {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(data)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function readPdf(file) {
  if(!file || file.size>2097152) throw Error('Select a PDF up to 2 MiB.')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('File read failed'))
    reader.readAsDataURL(file)
  })
}
export default function FinanceWorkflows({screen,rights,collegeId}) {
  const tabs=workflows[screen]
  const [kind,choose]=useState(tabs[0])
  const [data,set]=useState(null)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [draft,edit]=useState(null)
  const [query,search]=useState('')
  const [selected,select]=useState(null)
  const [csv,importRows]=useState('')
  const check=()=>{ if(String(selectedCollegeId())!==String(collegeId)) throw Error('College changed. Reload the workspace.') }
  async function run(operation) {
    wait(true); fail('')
    try {
      if (isPortalPreview()) {
        set(accountantPreviewData.workflowBook)
        return
      }
      check()
      if(operation) { await operation(); edit(null); select(null) }
      check()
      const [book,accounts,periods,funds]=await Promise.all([api.workflows(),...['accounts','periods','funds'].map(k=>api.options(k))])
      check()
      set({...book,accounts,periods,funds})
    } catch(e) { fail(e.message || 'Request failed. Refresh before retrying.') }
    finally { wait(false) }
  }
  useEffect(()=>{ if(rights.fees) run() },[rights.fees,collegeId])
  if(!rights.fees) return null
  const items=data?.items || []
  const access=data?.access
  const write=rights.edit && access?.canSubmit
  const approved=items.filter(x=>x.state==='APPROVED')
  const byKind=k=>approved.filter(x=>x.entry.kind===k)
  const sum=(k,id)=>byKind(k).filter(x=>x.entry.parent===id).reduce((n,x)=>n+Math.round(x.entry.amount*100),0)/100
  const cancelled=id=>byKind('Unmatch').some(x=>x.entry.parent===id)
  const matched=id=>byKind('Match').some(x=>x.entry.parent===id && !cancelled(x.id))
  const rows=items.filter(x=>kind==='Documents' ? data.files.some(f=>f.workflowId===x.id) : x.entry.kind===kind)
    .filter(x=>[x.entry.code,x.entry.description,x.state].join(' ').toLowerCase().includes(query.toLowerCase()))
    .sort((a,b)=>kind==='Deadline'?a.entry.date.localeCompare(b.entry.date):0)
  function options(f) {
    const records=arr=>arr.map(x=>[x.id,x.code || x.entry.code])
    if(f==='parent') return records(approved.filter(x=>parents[kind].includes(x.entry.kind)))
    if(f==='link' && kind==='Utilization') return records(byKind('Payment'))
    if(f==='link' && kind==='Grant') return records(data.funds.filter(x=>x.state==='APPROVED'))
    if(f==='period') return records(data.periods.filter(x=>x.state==='APPROVED'))
    if(['debit','credit'].includes(f) || (f==='link' && kind==='Bank'))
      return records(data.accounts.filter(x=>x.state==='APPROVED' && (f==='debit'?x.category==='EXPENSE':
        x.category==='ASSET' && Boolean(x.isCash)===(kind!=='Depreciation'))))
    if(f==='reference' && kind==='Asset') return [['STRAIGHT_LINE','Straight line per equal fiscal period']]
    if(f==='category' && kind==='Payment') return ['OPERATING','INVESTING','FINANCING'].map(x=>[x,x])
    if(f==='category' && kind==='Statement') return [['IN','Credit to bank'],['OUT','Debit from bank']]
  }
  function summary(x) {
    const e=x.entry
    if(x.state!=='APPROVED') return ''
    if(e.kind==='Asset') {
      const used=sum('Depreciation',x.id)
      return (byKind('Disposal').some(d=>d.entry.parent===x.id)?'Disposed':'Active')+' · accumulated '+money(used)+' · book value '+money(e.amount-used)
    }
    if(e.kind==='Grant') return 'Released '+money(sum('Release',x.id))+' · utilized '+money(sum('Utilization',x.id))+' · allocation remaining '+money(e.amount-sum('Utilization',x.id))
    if(['Expense','Claim'].includes(e.kind)) return 'Outstanding '+money(e.amount-sum('Payment',x.id))
    if(e.kind==='Match' && cancelled(x.id)) return 'Cancelled'
    if(e.kind==='Statement') return matched(x.id)?'Matched':'Unmatched'
    if(e.kind==='Deposit' && byKind('Reverse').some(r=>r.entry.parent===x.id)) return 'Reversed'
    return ''
  }
  function download(row) {
    run(async()=>{
      const file=await api.file(row.id)
      save(new Blob([Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))],{type:'application/octet-stream'}),file.filename)
    })
  }
  const change=(x,action)=>run(()=>api.change({id:x.id,revision:x.revision,action}))
  const details=items.find(x=>x.id===selected)
  const entry=draft?.entry
  const button='acct-button'
  return <section className="acct-panel book-panel">
    <header className="acct-panel__head">
      <h2>Finance register{data?.currency && <span className="acct-badge-pill">{data.currency}</span>}</h2>
      <button type="button" className="acct-button acct-button--secondary" disabled={busy} onClick={()=>run()}>Refresh</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Updating register…</p>}
    {data && <fieldset disabled={busy} className="book-form">
      <nav className="acct-workflow-tabs acct-workflow-tabs--inline">{tabs.map(t=><button type="button" key={t} aria-pressed={kind===t} className={kind===t?'is-active':''}
        onClick={()=>{choose(t);edit(null);select(null);search('');importRows('')}}>{t}</button>)}</nav>
      {screen==='tax-compliance' && <p>Administrative records only. Enter verified amounts. Statutory calculation and filing are disabled.</p>}
      {kind==='Statement' && <p>{byKind(kind).filter(x=>matched(x.id)).length} matched · {byKind(kind).filter(x=>!matched(x.id)).length} unmatched approved lines</p>}
      {kind==='Tax' && byKind(kind).map(x=><p key={x.id}>{x.entry.code} · approved transactions {money(sum('Transaction',x.id))}</p>)}
      <div className="acct-toolbar">
        <input id="acct-workflow-filter" name="workflowFilter" aria-label="Filter register" placeholder="e.g. Search financial records" value={query} onChange={e=>search(e.target.value)}/>
        {kind!=='Documents' && rights.create && access?.canSubmit && <button type="button" className="acct-button acct-button--primary" onClick={()=>edit({entry:{kind}})}><Plus size={14} aria-hidden="true" />New {kind}</button>}
        {['Grant','Tax','Transaction','Deadline'].includes(kind) && <button className={button} onClick={()=>{
          const report=rows.filter(x=>x.state==='APPROVED').map(x=>({...x,summary:summary(x),
            related:approved.filter(y=>parents[y.entry.kind]?.includes(kind) && y.entry.parent===x.id)}))
          save(new Blob([JSON.stringify({title:kind==='Grant'?'Draft utilization certificate - non-statutory':kind,currency:data.currency,report},null,2)],{type:'application/json'}),kind+'.json')
        }}>Export approved {kind==='Grant'?'certificate draft':'report'}</button>}
      </div>
      {entry && <form className="book-form" onSubmit={ev=>{
        ev.preventDefault()
        run(async()=>{
          if(csv && kind==='Statement' && !draft.id) {
            const lines=csv.trim().split(/\r?\n/).map(line=>{
              const [code,date,category,amount,description,...extra]=line.split(',')
              if(extra.length || !description || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(code) ||
                !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0,10)!==date ||
                !['IN','OUT'].includes(category) || !/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount)<=0)
                throw Error('Check statement columns, reference, date, direction and amount.')
              return {kind,parent:entry.parent,code,date,category,amount:Number(amount),description}
            })
            if(lines.length>100 || new Set(lines.map(l=>l.code.toUpperCase())).size!==lines.length) throw Error('Use up to 100 unique statement references.')
            for(const line of lines) { check(); await api.draft({entry:line}) }
            importRows('')
          } else await (draft.id?api.change:api.draft)({id:draft.id,revision:draft.revision,entry})
        })
      }}>
        {kind==='Statement' && !draft.id && <label>Import plain CSV lines (reference,YYYY-MM-DD,IN or OUT,amount,description). Each draft saves separately. Refresh after errors.
          <input type="file" accept=".csv" onChange={async ev=>{
            try { const file=ev.target.files[0]; if(file?.size>100000) throw Error('Maximum CSV size 100 KB'); importRows(file?await file.text():'') }
            catch(e){importRows('');fail(e.message)}
          }}/></label>}
        <div className="acct-toolbar">{['code','description','date',...fields[kind]].filter(f=>!csv || f==='parent').map(f=>{
          const opts=options(f)
          const label=specific[kind]?.[f] || (f==='link'?links[kind]:labels[f])
          const props={required:!['department','location','custodian'].includes(f),value:entry[f]??'',
            onChange:ev=>edit({...draft,entry:{...entry,[f]:numeric.has(f)&&ev.target.value!==''?Number(ev.target.value):ev.target.value}})}
          return <label key={f} className="acct-field">{label}
            {opts?<select {...props}><option value="">{!opts.length?'No approved options':kind==='Bank'&&f==='link'?'Select bank account (e.g. SBI)':f==='period'?'Select fiscal period (e.g. December 2026)':'Select'}</option>
              {opts.map(([id,text])=><option key={id} value={id}>{text} · {id}</option>)}</select>:
              <input {...props} type={['date','end'].includes(f)?'date':numeric.has(f)?'number':'text'} min={numeric.has(f)?0:undefined} step={f==='rate'?'any':['residual','amount'].includes(f)?'0.01':undefined} placeholder={workflowExample(screen,kind,f)}/>}
            {f==='period' && !opts.length && 'Approve a fiscal period under General ledger first.'}
          </label>
        })}</div>
        <div><button className={button}>Save draft</button> <button type="button" className={button} onClick={()=>{edit(null);importRows('')}}>Cancel</button></div>
      </form>}
      {!rows.length?<p>No records for this selection.</p>:<PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table">
        <thead><tr>{['ID','Reference','Date','Amount','State','Details'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(x=><tr key={x.id}><td>{x.id}</td><td>{x.entry.code} · {x.entry.description}</td>
          <td>{x.entry.date.slice(0,10)}</td><td>{x.entry.amount?money(x.entry.amount):'—'}</td>
          <td>{x.state} {summary(x)}</td><td><button className={button} onClick={()=>select(x.id)}>Open {x.entry.code}</button></td></tr>)}</tbody>
      </table></div></PaginatedTableRows>}
      {details && <section className="book-form">
        <h3>{details.entry.code} · revision {details.revision} · creator {details.creator} {details.journalId && ' · Journal '+details.journalId}</h3>
        <dl className="book-totals">{[...fields[details.entry.kind],'description'].map(k=><div key={k}>
          <dt>{specific[details.entry.kind]?.[k] || labels[k] || links[details.entry.kind]}</dt><dd>{details.entry[k]}</dd></div>)}</dl>
        {details.entry.kind==='Asset' && <details><summary>Depreciation schedule by period</summary>
          {Array.from({length:details.entry.life},(_,i)=>{
            const base=Math.round(details.entry.amount*100)-Math.round(details.entry.residual*100)
            const accrued=n=>Math.round(base*n/details.entry.life)
            return <p key={i}>{i+1} · charge {money((accrued(i+1)-accrued(i))/100)} · accumulated {money(accrued(i+1)/100)}</p>
          })}</details>}
        <div className="acct-toolbar">
          {details.state==='DRAFT' && details.creator===access.userId && <>
            {write && kind!=='Documents' && <button className={button} onClick={()=>edit({
              ...details,
              entry: { ...details.entry, date: details.entry.date?.slice(0,10), end: details.entry.end?.slice(0,10) }
            })}>Edit draft</button>}
            {write && <button className={button} onClick={()=>change(details,'SUBMIT')}>Submit</button>}
            {rights.create && access.canSubmit && <label>Attach PDF (2 MiB)<input type="file" accept=".pdf" onChange={ev=>{
              const file=ev.target.files[0]
              if(file) run(async()=>{const content=await readPdf(file);check();await api.upload({workflowId:details.id,filename:file.name,content})})
            }}/></label>}
          </>}
          {rights.edit && access.canReview && details.creator!==access.userId && ['SUBMITTED','REVIEWED'].includes(details.state)
            && !(details.entry.kind==='Payment' && [items.find(x=>x.id===details.entry.parent)?.creator,items.find(x=>x.id===details.entry.parent)?.approver].includes(access.userId))
            && [details.state==='SUBMITTED'?'REVIEW':'APPROVE','REJECT'].map(action=><button key={action} className={button} onClick={()=>change(details,action)}>{action}</button>)}
          {data.files.filter(f=>f.workflowId===details.id).map(f=><button key={f.id} className={button} onClick={()=>download(f)}>Download {f.filename} #{f.id}</button>)}
        </div>
        {data.events.filter(v=>v.workflowId===details.id).map((v,i)=><p key={i}>{v.recordedAt} · {v.action} · user {v.actor}</p>)}
      </section>}
    </fieldset>}
  </section>
}
