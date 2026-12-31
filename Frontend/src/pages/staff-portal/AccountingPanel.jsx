import { useEffect, useState } from 'react'
import { accountingApi as api } from '../../api/apiEndpoints.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'
import Pagination from '../../components/common/Pagination.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import './accounting-panel.css'

export const accountingScreens = {
  'budget-ledger': ['budgets', 'general-ledger', 'periods'],
  cashbook: ['cashbook'],
  budgets: ['budgets', 'funds', 'periods', 'accounts'],
  'funds-grants': ['funds', 'budgets', 'periods', 'accounts'],
  'general-ledger': ['general-ledger', 'journals', 'accounts', 'periods'],
  'trial-balance': ['trial-balance', 'periods'],
  investments: ['investments'],
  'income-expenditure': ['income-expenditure'],
  'balance-sheet': ['balance-sheet'],
  'cash-flow': ['cash-flow'],
  'audit-findings': ['observations'],
}
const titles = {
  cashbook: 'Cash book entries',
  budgets: 'Budgets', funds: 'Funds', periods: 'Fiscal periods', accounts: 'Chart of accounts',
  investments: 'Fixed deposits', observations: 'Audit observations', journals: 'Journals',
  'general-ledger': 'General ledger', 'trial-balance': 'Trial balance',
  'income-expenditure': 'Income & expenditure', 'balance-sheet': 'Balance sheet', 'cash-flow': 'Cash flow',
}

const columns = {
  periods: ['startsOn', 'endsOn'], accounts: ['category', 'isCash'], funds: [],
  budgets: ['periodId', 'fundId', 'accountId', 'allocation', 'utilized'],
  investments: ['institution', 'instrument', 'principal', 'startsOn', 'maturesOn'],
  observations: ['ownerId', 'dueOn', 'evidenceRef'], journals: ['entryDate', 'periodId'],
  'general-ledger': ['journalId','entryDate', 'code', 'description', 'accountCode', 'debit', 'credit', 'budgetId', 'flowClass'],
  cashbook: ['entryDate', 'code', 'description', 'accountCode', 'debit', 'credit'],
  'trial-balance': ['code', 'name', 'category', 'opening', 'debit', 'credit', 'closing'],
  'income-expenditure': ['code', 'name', 'category', 'debit', 'credit'],
  'balance-sheet': ['code', 'name', 'category', 'closing'],
  'cash-flow': ['code', 'name', 'opening', 'operating', 'investing', 'financing', 'closing'],
}
const totals = {
  'trial-balance': ['openingDebit','openingCredit','debit','credit','closingDebit','closingCredit'],
  'income-expenditure': ['income','expenditure','surplus'],
  'balance-sheet': ['assets','liabilities','equity','accumulatedResult'],
  'cash-flow': ['opening','operating','investing','financing','netChange','closing'],
}
const amounts = new Set([...Object.values(totals).flat(),'allocation','utilized','principal','debit','credit'])
const fieldLabels = { id: 'ID', periodId: 'Fiscal period ID', fundId: 'Fund ID', accountId: 'Account ID', journalId: 'Journal ID', budgetId: 'Budget', accountCode: 'Account', ownerId: 'Owner', dueOn: 'Due date', code: 'Code', startsOn: 'Starts on', endsOn: 'Ends on', entryDate: 'Entry date', allocation: 'Budget amount', utilized: 'Spent', state: 'Status' }
const label = field => fieldLabels[field] || field.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./, c => c.toUpperCase()).replace(/ Id$/, ' ID')
const amount = n => typeof n === 'number' && Number.isFinite(n)
  ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Unavailable'
function display(field, value) {
  if (amounts.has(field)) return amount(value)
  if (value == null) return '—'
  if (field === 'isCash') return value ? 'Yes' : 'No'
  if (/On$|^entryDate$/.test(field)) return String(value).slice(0,10)
  return String(value)
}

function message(error) {
  if (error.status === 403) return 'Accounting permission is required for this college.'
  if (error.status === 409) return 'The record conflicts with saved data. Refresh and check the code, state and period before retrying.'
  if (error.code === 'ACCOUNTING_SCHEMA') return 'Accounting is not installed for this college.'
  if (error.status === 404) return 'This accounting resource is unavailable. Check the backend version and refresh.'
  return error.message || 'Accounting request failed. Please refresh.'
}

function useLoad(key, read, previewData) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!key) return
    let active = true
    setResult(null)
    if (isPortalPreview()) {
      setResult({ key, data: previewData })
      return () => { active = false }
    }
    read().then(data => { if (active) setResult({ key, data }) })
      .catch(error => { if (active) setResult({ key, error: message(error) }) })
    return () => { active = false }
  }, [key])
  return key && result?.key === key ? result : {}
}

function Grid({ fields, rows, action, labels = {} }) {
  const columnCount = fields.length + (action ? 1 : 0)
  return <div className="acct-table-wrap acct-accounting-table-wrap"><table className="acct-table acct-accounting-table">
    <thead><tr>{fields.map(field => <th key={field}>{labels[field] || label(field)}</th>)}{action && <th>Action</th>}</tr></thead>
    <tbody>{rows.length ? rows.map((row, index) => <tr key={row.id ?? index}>
      {fields.map(field => <td key={field} className={amounts.has(field) ? 'book-number' : undefined}>{display(field, row[field])}</td>)}
      {action && <td>{action(row)}</td>}
    </tr>) : <tr><td className="acct-accounting-table__empty" colSpan={columnCount}>No records for this selection.</td></tr>}</tbody>
  </table></div>
}
function Pages({ result, change }) {
  if (!result.totalCount) return null
  const pageSize = result.pageSize || 25
  return <Pagination currentPage={result.page} totalPages={result.totalPages} pageSize={pageSize} onPageChange={change}
    recordCount={result.totalCount} firstRecord={(result.page - 1) * pageSize + 1}
    lastRecord={Math.min(result.page * pageSize, result.totalCount)} />
}

function Picker({ label: title, value, choices, change, empty, required = false }) {
  return <label className="acct-field"><span>{title}</span>
    <select required={required} value={value || ''} onChange={event => change(event.target.value)}>
      <option value="">{empty || 'Select'}</option>
      {choices.map(item => typeof item === 'string'
        ? <option key={item}>{item}</option>
        : <option key={item.id} value={item.id}>{item.code} · {item.description} (#{item.id})</option>)}
    </select>
  </label>
}

function sampleReport(name) {
  const entries = [
    { journalId: 2213, entryDate: `${new Date().getFullYear()}-12-30`, code: 'JRN-2026-041', description: 'Monthly tuition fee collection', accountCode: 'BANK-001', debit: 124000, credit: 0, budgetId: null, flowClass: 'OPERATING' },
    { journalId: 2213, entryDate: `${new Date().getFullYear()}-12-30`, code: 'JRN-2026-041', description: 'Monthly tuition fee collection', accountCode: 'FEE-REV', debit: 0, credit: 124000, budgetId: null, flowClass: 'OPERATING' },
  ]
  const statements = {
    'income-expenditure': { income: 124000, expenditure: 18500, surplus: 105500, rows: [{ code: 'FEE-REV', name: 'Tuition fee revenue', category: 'INCOME', debit: 0, credit: 124000 }, { code: 'LAB-EXP', name: 'Laboratory expenses', category: 'EXPENSE', debit: 18500, credit: 0 }] },
    'balance-sheet': { assets: 624000, liabilities: 18000, equity: 500000, accumulatedResult: 106000, rows: [{ code: 'BANK-001', name: 'College operating account', category: 'ASSET', closing: 624000 }, { code: 'PAYABLES', name: 'Supplier payables', category: 'LIABILITY', closing: 18000 }] },
    'cash-flow': { opening: 500000, operating: 105500, investing: -18500, financing: 0, netChange: 87000, closing: 587000, rows: [{ code: 'BANK-001', name: 'College operating account', opening: 500000, operating: 105500, investing: -18500, financing: 0, closing: 587000 }] },
    'trial-balance': { openingDebit: 500000, openingCredit: 500000, debit: 142500, credit: 142500, closingDebit: 624000, closingCredit: 624000, rows: [{ code: 'BANK-001', name: 'College operating account', category: 'ASSET', opening: 500000, debit: 124000, credit: 0, closing: 624000 }, { code: 'FEE-REV', name: 'Tuition fee revenue', category: 'INCOME', opening: 0, debit: 0, credit: 124000, closing: 124000 }] },
  }
  if (name === 'cashbook' || name === 'general-ledger') return { currencyCode: 'INR', page: 1, pageSize: 25, totalPages: 1, totalCount: entries.length, items: entries }
  return { hasPostings: true, currencyCode: 'INR', periodState: 'CLOSED', statement: statements[name] }
}

function IncomeExpenditureTables({ statement }) {
  const rows = Array.isArray(statement?.rows) ? statement.rows : []
  const rupees = value => typeof value === 'number' && Number.isFinite(value)
    ? `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : 'Unavailable'
  const isIncome = row => /income|revenue/i.test(String(row.category || ''))
  const amountFor = row => {
    if (typeof row.amount === 'number') return row.amount
    return isIncome(row) ? (Number(row.credit) || 0) - (Number(row.debit) || 0)
      : (Number(row.debit) || 0) - (Number(row.credit) || 0)
  }
  const groups = [
    { key: 'income', title: 'Income', rows: rows.filter(isIncome), total: statement?.income },
    { key: 'expenditure', title: 'Expenditure', rows: rows.filter(row => !isIncome(row)), total: statement?.expenditure },
  ]
  const totalFor = group => typeof group.total === 'number'
    ? group.total
    : group.rows.reduce((sum, row) => sum + amountFor(row), 0)

  return <div className="acct-statement-groups">
    {groups.map(group => {
      const total = typeof group.total === 'number' || group.rows.length ? totalFor(group) : null
      return <section className="acct-statement-group" key={group.key} aria-label={`${group.title} statement`}>
        <h3>{group.title}</h3>
        <div className="acct-table-wrap acct-accounting-table-wrap">
          <table className="acct-table acct-accounting-table acct-statement-table">
            <thead><tr><th>Account head</th><th className="book-number">Amount (₹)</th></tr></thead>
            <tbody>
              {group.rows.length ? group.rows.map((row, index) => <tr key={row.code || index}>
                <td>{row.name || row.description || row.code || '—'}</td>
                <td className="book-number">{rupees(amountFor(row))}</td>
              </tr>) : <tr><td colSpan="2" className="acct-accounting-table__empty">No {group.title.toLowerCase()} records for this period.</td></tr>}
            </tbody>
            <tfoot><tr><th>Total {group.title.toLowerCase()}</th><th className="book-number">{total === null ? '—' : rupees(total)}</th></tr></tfoot>
          </table>
        </div>
      </section>
    })}
  </div>
}

function SingleStatementTable({ rows, emptyText, sectionLabel = 'Section' }) {
  const money = value => typeof value === 'number' && Number.isFinite(value)
    ? `\u20B9${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'
  return <div className="acct-table-wrap acct-accounting-table-wrap">
    <table className="acct-table acct-accounting-table acct-statement-table acct-single-statement-table">
      <thead><tr><th>Account head</th><th>{sectionLabel}</th><th className="book-number">{'Amount (' + '\u20B9' + ')'}</th></tr></thead>
      <tbody>{rows.length ? rows.map((row, index) => <tr key={row.key || row.code || index}>
        <td>{row.label || row.name || row.code}</td><td>{row.section || '—'}</td><td className="book-number">{money(row.amount)}</td>
      </tr>) : <tr><td colSpan="3" className="acct-accounting-table__empty">{emptyText}</td></tr>}</tbody>
    </table>
  </div>
}

function BalanceSheetTables({ statement }) {
  const rows = Array.isArray(statement?.rows) ? statement.rows : []
  const assets = rows.filter(row => row.category === 'ASSET').map(row => ({ ...row, amount: Number(row.closing) || 0, section: 'Asset' }))
  const obligations = rows.filter(row => ['LIABILITY', 'EQUITY'].includes(row.category))
    .map(row => ({ ...row, amount: -(Number(row.closing) || 0), section: row.category === 'LIABILITY' ? 'Liability' : 'Equity' }))
  if (typeof statement?.accumulatedResult === 'number') obligations.push({ key: 'accumulated-result', label: 'Accumulated result', amount: statement.accumulatedResult, section: 'Equity' })
  const tableRows = [...assets, ...obligations]
  if (typeof statement?.assets === 'number') tableRows.push({ key: 'total-assets', label: 'Total assets', amount: statement.assets, section: 'Total' })
  if (typeof statement?.liabilities === 'number' && typeof statement?.equity === 'number' && typeof statement?.accumulatedResult === 'number')
    tableRows.push({ key: 'total-liabilities-equity', label: 'Total liabilities & equity', amount: statement.liabilities + statement.equity + statement.accumulatedResult, section: 'Total' })
  return <SingleStatementTable rows={tableRows} emptyText="No balance sheet records for this period." />
}

function CashFlowTables({ statement }) {
  const rows = statement ? [
    { key: 'opening', label: 'Opening cash balance', section: 'Cash position', amount: statement.opening },
    { key: 'operating', label: 'Operating activities', section: 'Cash flow activity', amount: statement.operating },
    { key: 'investing', label: 'Investing activities', section: 'Cash flow activity', amount: statement.investing },
    { key: 'financing', label: 'Financing activities', section: 'Cash flow activity', amount: statement.financing },
    { key: 'net-change', label: 'Net change in cash', section: 'Cash position', amount: statement.netChange },
    { key: 'closing', label: 'Closing cash balance', section: 'Cash position', amount: statement.closing },
  ] : []
  return <SingleStatementTable rows={rows} emptyText="No cash flow records for this period." sectionLabel="Type" />
}
function sampleRegister(name, page) {
  const sample = accountantPreviewData.accounting
  const records = name === 'periods' ? sample.periods
    : name === 'accounts' ? sample.accounts
      : name === 'funds' ? sample.funds
        : sample.items.filter(row => name === 'journals' ? row.code.startsWith('JRN-')
          : name === 'budgets' ? row.code.startsWith('BUD-')
            : name === 'investments' ? row.code.startsWith('INV-')
              : name === 'observations' ? row.code.startsWith('AUD-') : false)
  return { items: records.map(row => ({ ...row, version: row.version ?? 1 })), page, pageSize: 25, totalCount: records.length, totalPages: 1, currencyCode: 'INR', access: { canSubmit: false, canReview: false } }
}

function accountingExample(screen, field) {
  if (screen === 'periods' && field === 'code') return 'e.g. FY2026-27'
  if (screen === 'periods' && field === 'description') return 'e.g. Academic year 2026-2027'
  if (field === 'description') return screen === 'cashbook' ? 'e.g. College fee deposit' : 'e.g. Monthly fee collection'
  if (field === 'code') return screen === 'cashbook' ? 'e.g. TXN123456' : 'e.g. FIN2026001'
  if (field === 'institution') return 'e.g. State Bank of India'
  if (field === 'instrument') return 'e.g. Fixed deposit'
  if (field === 'principal' || field === 'allocation') return 'e.g. 50000'
  if (field === 'evidenceRef') return 'e.g. CH2026001'
  if (field === 'ownerId') return 'e.g. Enter staff ID'
  return undefined
}

function Report({ name, onSetupAccount }) {
  const [period, setPeriod] = useState('')
  const [account, setAccount] = useState('')
  const [page, setPage] = useState(1)
  const cash = name === 'cashbook'
  const ledger = cash || name === 'general-ledger'
  const reportName = cash ? 'general-ledger' : name
  const ready = period && (!cash || account)
  const refs = useLoad(name, () => Promise.all([api.options('periods'), ledger ? api.options('accounts') : []]), [accountantPreviewData.accounting.periods, ledger ? accountantPreviewData.accounting.accounts : []])
  const periods = refs.data?.[0].filter(r => ['APPROVED','CLOSING','CLOSED'].includes(r.state)) || []
  useEffect(() => {
    if (!period && periods.length) setPeriod(String(periods[0].id))
  }, [period, periods])
  const result = useLoad(ready && [name, period, account, page].join('/'), () => api.report(reportName, period, page, account), sampleReport(name))
  if (refs.error) return <p role="alert">{refs.error}</p>
  if (!refs.data) return <p role="status">Loading fiscal periods…</p>
  if (!periods.length) return name === 'income-expenditure' ? <IncomeExpenditureTables />
    : name === 'balance-sheet' ? <BalanceSheetTables />
      : name === 'cash-flow' ? <CashFlowTables /> : <Grid fields={columns[name]} rows={[]} />
  const data = result.data
  const accounts = refs.data[1].filter(r => r.state === 'APPROVED' && (!cash || r.isCash))
  if (cash && !accounts.length) return <div className="acct-empty acct-period-empty"><span>An approved cash account is required to show cash book entries.</span><button type="button" className="acct-button acct-button--secondary" onClick={onSetupAccount}>Set up cash account</button></div>
  return <>
    <div className="acct-toolbar">
      <Picker label="Report period" empty="Select period (e.g. December 2026)" choices={periods} value={period} change={v => { setPeriod(v); setPage(1) }} />
      {ledger && <Picker label={cash ? 'Cash account' : 'Account'} empty={cash ? 'Select' : 'All accounts'} choices={accounts}
        value={account} change={v => { setAccount(v); setPage(1) }} />}
    </div>
    {ready && (result.error ? <p role="alert">{result.error}</p> : !data ? <p role="status">Loading posted entries…</p> :
      ledger ? <><p>Posted lines · {data.currencyCode}</p><Grid fields={columns[reportName]} rows={data.items} /><Pages result={data} change={setPage} /></> :
      !data.hasPostings ? name === 'income-expenditure' ? <IncomeExpenditureTables statement={data.statement} />
        : name === 'balance-sheet' ? <BalanceSheetTables statement={data.statement} />
          : name === 'cash-flow' ? <CashFlowTables statement={data.statement} />
            : <p>No posted entries through this period.</p> :
      <><p>Posted entries · {data.currencyCode} · Period {data.periodState.toLowerCase()}</p>
        {name === 'income-expenditure' ? <IncomeExpenditureTables statement={data.statement} />
          : name === 'balance-sheet' ? <BalanceSheetTables statement={data.statement} />
            : name === 'cash-flow' ? <CashFlowTables statement={data.statement} /> : <>
          <dl className="book-totals">{totals[name].map(k => <div key={k}><dt>{label(k)}</dt><dd>{amount(data.statement[k])}</dd></div>)}</dl>
          <Grid fields={columns[name]} rows={data.statement.rows} />
          <p>Opening and closing account balances use debit minus credit. Only journals posted in this ledger are included.</p>
        </>}
      </>)}
  </>
}

function Review({ name, record, access, rights, save, busy }) {
  const detail = useLoad(String(record.id), () => Promise.all([api.history(record.id), name === 'journals' ? api.lines(record.id) : []]), [accountantPreviewData.accounting.events, name === 'journals' ? accountantPreviewData.accounting.journalLines : []])
  if (detail.error) return <p role="alert">{detail.error}</p>
  if (!detail.data) return <p role="status">Loading history…</p>
  const [events, lines] = detail.data
  const last = events.at(-1)
  if (!last || last.version !== record.version) return <p role="alert">Record changed. Refresh before reviewing.</p>
  const actions = []
  if (rights.edit && access?.canReview && access.userId !== last.actorId) {
    if (record.state === 'SUBMITTED') actions.push('APPROVE','REJECT')
    if (['RESOLVED','CLOSING'].includes(record.state)) actions.push('CLOSE','RETURN')
  }
  if (rights.edit && access?.canSubmit && record.state === 'APPROVED') {
    if (name === 'periods') actions.push('REQUEST_CLOSE')
    if (name === 'observations' && record.ownerId === access.userId) actions.push('RESOLVE')
  }
  return <>
    <h3>{record.code} · {record.description}</h3>
    {name === 'journals' && <Grid rows={lines} fields={['lineNo','accountId','debit','credit','budgetId','flowClass']} />}
    <Grid rows={events} fields={['recordedAt','actorId','action','state','note']} />
    {actions.length > 0 && (name !== 'journals' || lines.length >= 2) &&
      <form className="acct-toolbar" onSubmit={event => {
        event.preventDefault()
        const input = new FormData(event.currentTarget)
        save(() => api.decide(record.id, { version: record.version, action: input.get('action'), note: input.get('note').trim() }))
      }}>
        <label className="acct-field">Decision<select name="action" required defaultValue="">
          <option value="">Choose action</option>{actions.map(a => <option key={a}>{a}</option>)}
        </select></label>
        <label className="acct-field">Review note<input name="note" required maxLength={500} /></label>
        <button className="acct-button" disabled={busy}>Record decision</button>
      </form>}
  </>
}

const formFields = {
  periods: ['startsOn','endsOn'], accounts: ['category','isCash'], funds: [],
  investments: ['instrument','institution','principal','startsOn','maturesOn'],
  observations: ['ownerId','dueOn','evidenceRef'], journals: ['periodId','entryDate'],
  budgets: ['periodId','fundId','accountId','allocation'],
}
const inputLimits = { code: 64, description: 500, institution: 150, evidenceRef: 200 }
const idFields = ['periodId','accountId','fundId','ownerId','budgetId']
const blankLine = () => ({ accountId:'', debit:'', credit:'', budgetId:'', flowClass:'' })

function moneyValue(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(value)) ||
      !Number.isSafeInteger(Math.round(n * 100)) || Math.round(n * 100) / 100 !== n)
    throw new Error('Enter a positive amount with at most two decimal places.')
  return n
}

function submission(name, fields, lines) {
  const body = {}
  for (const key of ['code','description', ...formFields[name]]) {
    const value = fields[key]
    if (key === 'isCash') body.isCash = Boolean(value)
    else if (key === 'maturesOn' && !value && fields.instrument === 'OTHER') body.maturesOn = null
    else if (amounts.has(key)) body[key] = moneyValue(value)
    else if (idFields.includes(key)) {
      if (!Number.isSafeInteger(Number(value)) || Number(value) <= 0) throw new Error('Select a valid ' + label(key) + '.')
      body[key] = Number(value)
    } else {
      if (!value?.trim()) throw new Error(label(key) + ' is required.')
      body[key] = value.trim()
    }
  }
  if (body.endsOn && body.endsOn < body.startsOn) throw new Error('The period end cannot precede its start.')
  if (body.maturesOn && body.maturesOn <= body.startsOn) throw new Error('Maturity must follow the placement date.')
  if (name === 'journals') {
    body.lines = lines.map(line => {
      if (!line.accountId || Boolean(line.debit) === Boolean(line.credit)) throw new Error('Choose one account and either a debit or credit per line.')
      return { accountId: Number(line.accountId), debit: line.debit ? moneyValue(line.debit) : 0,
        credit: line.credit ? moneyValue(line.credit) : 0, budgetId: Number(line.budgetId) || null, flowClass: line.flowClass || null }
    })
    const sum = (key, rows) => rows.reduce((total, l) => total + BigInt(Math.round(l[key] * 100)), 0n)
    const transfers = body.lines.filter(l => l.flowClass === 'TRANSFER')
    if (new Set(body.lines.map(l => l.accountId)).size < 2 || sum('debit', body.lines) !== sum('credit', body.lines) ||
        sum('debit', transfers) !== sum('credit', transfers))
      throw new Error('Balance debits and credits across distinct accounts. Transfers must also balance.')
  }
  return body
}

function Create({ name, busy, save }) {
  const [fields, setFields] = useState({})
  const [lines, setLines] = useState([blankLine(),blankLine()])
  const refs = useLoad(name, async () => {
    const needed = name === 'budgets' ? ['periods','accounts','funds'] : name === 'journals' ? ['periods','accounts','budgets'] : []
    return Object.fromEntries(await Promise.all(needed.map(async key => [key,(await api.options(key)).filter(row => row.state === 'APPROVED')])))
  }, { periods: accountantPreviewData.accounting.periods, accounts: accountantPreviewData.accounting.accounts, funds: accountantPreviewData.accounting.funds, budgets: accountantPreviewData.accounting.items.filter(row => row.code.startsWith('BUD-')) })
  if (refs.error) return <p role="alert">{refs.error}</p>
  if (!refs.data) return <p role="status">Loading approved records…</p>
  const { periods, accounts, funds, budgets } = refs.data
  const choices = { category: ['ASSET','LIABILITY','EQUITY','INCOME','EXPENSE'], instrument: ['FIXED_DEPOSIT','OTHER'],
    periodId: periods, accountId: accounts?.filter(a => a.category === 'EXPENSE'), fundId: funds }
  function update(key, value) {
    setFields({ ...fields, [key]: value, ...(key === 'category' ? { isCash: false } : {}) })
    if (key === 'periodId') setLines(lines.map(l => ({ ...l, budgetId: '' })))
  }
  function input(key) {
    const title = key === 'ownerId' ? 'Owner user ID' : label(key)
    const value = fields[key] ?? ''
    if (choices[key]) return <Picker key={key} required label={title} choices={choices[key]} value={value}
      change={v => update(key,v)} empty={choices[key].length ? 'Select' : 'No approved options'} />
    if (key === 'isCash') return fields.category === 'ASSET' && <label key={key}>
      <input type="checkbox" checked={Boolean(value)} onChange={e => update(key,e.target.checked)} /> Cash account</label>
    const type = /On$|^entryDate$/.test(key) ? 'date' : key === 'ownerId' ? 'number' : 'text'
    const optional = key === 'maturesOn' && fields.instrument === 'OTHER'
    return <label className="acct-field" key={key}>{title}{optional && ' (optional)'}
      <input type={type} value={value} required={!optional} maxLength={inputLimits[key]} inputMode={amounts.has(key) ? 'decimal' : undefined} placeholder={accountingExample(name,key)}
        pattern={key === 'code' ? '[A-Za-z0-9][A-Za-z0-9._\\/\\-]{0,63}' : undefined}
        onChange={e => update(key,e.target.value)} /></label>
  }
  return <form className="book-form" onSubmit={event => {
    event.preventDefault()
    save(() => api.submit(name, submission(name,fields,lines)))
  }}>
    <div className="acct-form-grid">{['code','description',...formFields[name]].map(input)}</div>
    {name === 'journals' && <>
      {lines.map((line, i) => {
        const account = accounts.find(a => String(a.id) === line.accountId)
        const set = changes => setLines(lines.map((l,j) => i === j ? { ...l,...changes } : l))
        const matching = budgets.filter(b => b.accountId === account?.id && String(b.periodId) === fields.periodId)
        return <fieldset className="acct-toolbar" key={i}><legend>Line {i+1}</legend>
          <Picker required label="Account" choices={accounts} value={line.accountId} change={accountId => set({accountId,budgetId:'',flowClass:''})} />
          {['debit','credit'].map(k => <label key={k} className="acct-field">{label(k)}
            <input inputMode="decimal" value={line[k]} onChange={e => set({[k]:e.target.value})} /></label>)}
          {Boolean(account?.isCash) && <Picker required label="Cash flow" value={line.flowClass}
            choices={['OPERATING','INVESTING','FINANCING','TRANSFER']} change={flowClass => set({flowClass})} />}
          {matching.length > 0 && <Picker label="Budget" empty="Untagged" choices={matching} value={line.budgetId} change={budgetId => set({budgetId})} />}
          {lines.length > 2 && <button type="button" className="acct-button" onClick={() => setLines(lines.filter((_,j)=>i!==j))}>Remove</button>}
        </fieldset>
      })}
      <button type="button" className="acct-button" disabled={lines.length>=200} onClick={() => setLines([...lines,blankLine()])}>Add line</button>
    </>}
    <p>Submission requires independent review. Only approved journals change posted balances.</p>
    <button type="submit" className="acct-button acct-button--primary" disabled={busy}>{busy ? 'Saving…' : 'Submit for review'}</button>
  </form>
}

function Register({ name, rights, collegeId, onRefresh }) {
  const [page, setPage] = useState(1)
  const [revision, refresh] = useState(0)
  const [selected, select] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, notify] = useState(null)
  const { data, error } = useLoad(name+'/'+page+'/'+revision, () => api.register(name,page), sampleRegister(name, page))
  async function save(operation) {
    if (busy) return
    setBusy(true)
    notify(null)
    try {
      if (String(selectedCollegeId()) !== String(collegeId)) throw new Error('College changed. Reload this workspace.')
      const result = await operation()
      notify({ text: 'Record #' + result.id + ' · ' + result.state })
      select(null)
      setPage(1)
      refresh(v => v+1)
    } catch (e) { notify({ error: true, text: message(e) }) }
    finally { setBusy(false) }
  }
  if (error) return <p role="alert">{error}</p>
  if (!data) return <p role="status">Loading register…</p>
  const canCreate = rights.create && data.access?.canSubmit === true
  const tableFields = name === 'investments' ? ['code','institution','instrument','principal','startsOn','maturesOn','state']
    : name === 'observations' ? ['code','description','state']
      : ['code','description',...columns[name],'state']
  const tableLabels = name === 'periods' ? { startsOn: 'Period starts', endsOn: 'Period ends' }
    : name === 'investments' ? { startsOn: 'Deposit date', maturesOn: 'Maturity date' }
      : name === 'observations' ? { description: 'Observation' } : undefined
  const createLabel = name === 'periods' ? 'New fiscal period' : name === 'investments' ? 'Add fixed deposit' : name === 'budgets' ? 'New budget' : 'New record'
  return <>
    {name === 'observations' ? <header className="acct-audit-heading">
      <h2>{titles[name]}</h2>
      <div className="acct-toolbar">
        {selected ? <button type="button" className="acct-button" disabled={busy} onClick={() => { select(null); notify(null) }}>Back to register</button>
          : canCreate ? <button type="button" className="acct-button acct-button--primary" onClick={() => { select('new'); notify(null) }}>{createLabel}</button>
          : <span>Submission access unavailable</span>}
        {name !== 'observations' && data.currencyCode && <span>Currency · {data.currencyCode}</span>}
        <button type="button" className="acct-button" onClick={onRefresh}>Refresh</button>
      </div>
    </header> : <div className="acct-toolbar">
      {selected ? <button className="acct-button" disabled={busy} onClick={() => { select(null); notify(null) }}>Back to register</button>
        : canCreate ? <button className="acct-button acct-button--primary" onClick={() => { select('new'); notify(null) }}>{createLabel}</button>
        : <span>Submission access unavailable</span>}
      {data.currencyCode && <span>Currency · {data.currencyCode}</span>}
    </div>}
    {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {selected === 'new' ? canCreate && <Create {...{name,busy,save}} /> :
      selected ? <Review {...{name,busy,save,rights}} record={selected} access={data.access} /> :
      <><Grid fields={tableFields} labels={tableLabels} rows={data.items}
        action={record => name === 'observations' ? <div className="acct-row-actions">
          <button type="button" className="acct-button" onClick={() => { select(record); notify(null) }}>View</button>
          <button type="button" className="acct-button" disabled title="Editing audit observations is not available yet">Edit</button>
          <button type="button" className="acct-button" disabled title="Deleting audit observations is not available yet">Delete</button>
        </div> : <button className="acct-button" onClick={() => { select(record); notify(null) }}>View</button>} />
      <Pages result={data} change={setPage} /></>}
  </>
}

export default function AccountingPanel({ screen, rights, collegeId }) {
  const tabs = accountingScreens[screen]
  const [name, choose] = useState(tabs[0])
  const [revision, refresh] = useState(0)
  useEffect(() => { if (!tabs.includes(name)) choose(tabs[0]) }, [name, tabs])
  if (!rights.fees) return <p className="acct-empty" role="status">Finance view permission is required.</p>
  const report = name === 'cashbook' || name === 'general-ledger' || totals[name]
  return <section className={`acct-panel book-panel${screen === 'audit-findings' ? ' book-panel--audit' : ''}`}>
    {screen !== 'audit-findings' && <header className="acct-panel__head"><h2>{titles[name]}</h2>
      <div className="acct-toolbar">{screen === 'cashbook' && ['periods','accounts'].includes(name) && <button type="button" className="acct-button acct-button--secondary" onClick={() => choose('cashbook')}>Back to cash book</button>}
        <button className="acct-button" onClick={() => refresh(v => v+1)}>Refresh</button>
      </div>
    </header>}
    {tabs.length > 1 && <nav className="acct-workflow-tabs" aria-label="Accounting registers">
      {tabs.map(key => <button type="button" key={key} className={key === name ? 'is-active' : ''}
        aria-pressed={key === name} onClick={() => choose(key)}>{titles[key]}</button>)}
    </nav>}
    {report ? <Report key={name+revision} name={name} onSetupAccount={() => choose('accounts')} /> :
      <Register key={name+revision} {...{name,rights,collegeId}} onRefresh={() => refresh(v => v+1)} />}
  </section>
}
