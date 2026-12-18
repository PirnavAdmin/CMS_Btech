import { useEffect, useMemo, useState } from 'react'
import { FiCheckCircle, FiClock, FiDownload, FiFileText, FiSearch, FiShield, FiAlertCircle, FiEye } from 'react-icons/fi'
import Pagination, { DEFAULT_PAGE_SIZE as PAGE_SIZE } from '../../components/common/Pagination.jsx'
import useStaffPortal from './useStaffPortal.js'
import './staff-documents.css'

const EMPTY_DOCUMENTS = []
const dateValue = value => {
  if (!value || value === '—') return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}

export default function StaffDocuments() {
  const { snapshot, loading } = useStaffPortal()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const pageSize = PAGE_SIZE
  const documents = snapshot?.documents || EMPTY_DOCUMENTS
  const categories = useMemo(() => [...new Set(documents.map(doc => doc.type || 'Other'))].sort(), [documents])
  const filteredDocuments = useMemo(() => documents.filter(doc => {
    const matchesQuery = `${doc.name} ${doc.fileName} ${doc.type} ${doc.remarks}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesQuery && (category === 'all' || doc.type === category) && (status === 'all' || doc.status === status)
  }), [documents, query, category, status])
  useEffect(() => { setPage(1) }, [query, category, status])
  const pageCount = Math.max(1, Math.ceil(filteredDocuments.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const firstRecord = filteredDocuments.length ? (currentPage - 1) * pageSize + 1 : 0
  const lastRecord = Math.min(currentPage * pageSize, filteredDocuments.length)
  const pageDocuments = filteredDocuments.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const verified = documents.filter(doc => doc.status === 'Verified').length
  const pending = documents.filter(doc => doc.status === 'Pending').length
  const rejected = documents.filter(doc => doc.status === 'Rejected').length
  const apiHealth = snapshot?.apiHealth?.documents
  const restricted = apiHealth === 'restricted'

  return (
    <main className="sp-page sd-page">
      <header className="sp-heading sd-heading">
        <div>
          <p className="sp-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>My Documents</h1>
          <p>View your employment records and check their verification status.</p>
        </div>

        <div className="sd-heading-aside">
          <section className="sd-summary-grid" aria-label="Document summary">
        {[
          ['Total documents', documents.length, FiFileText, 'neutral'],
          ['Verified', verified, FiCheckCircle, 'success'],
          ['Pending review', pending, FiClock, 'warning'],
          ['Needs attention', rejected, FiAlertCircle, 'danger'],
        ].map(([label, value, Icon, tone]) => (
          <article className={`sd-summary-card sd-summary-card--${tone}`} key={label}>
            <span className="sd-summary-icon"><Icon aria-hidden="true" /></span>
            <div><span>{label}</span><strong>{loading && !snapshot ? '—' : value}</strong></div>
          </article>
        ))}
          </section>
        </div>
      </header>

      <section className="sd-documents-card" aria-labelledby="sd-documents-title">
        <header className="sd-card-heading">
          <div>
            <p className="sp-eyebrow">PERSONAL REPOSITORY</p>
            <h2 id="sd-documents-title">Uploaded documents</h2>
            <p>Documents available to your account from the institution.</p>
          </div>
          <span className="sd-private-label"><FiShield aria-hidden="true" /> Private to your account</span>
        </header>

        {restricted && <div className="sd-inline-alert" role="status"><FiShield aria-hidden="true" /><span>Your account does not have permission to view documents. Contact your administrator if you need access.</span></div>}
        {!restricted && apiHealth && apiHealth !== 'ok' && <div className="sd-inline-alert" role="alert"><FiAlertCircle aria-hidden="true" /><span>Documents could not be loaded. Check your connection and try refreshing.</span></div>}

        <div className="sd-toolbar">
          <label className="sd-search"><FiSearch aria-hidden="true" /><input type="search" placeholder="Search documents" aria-label="Search documents" value={query} onChange={event => setQuery(event.target.value)} /></label>
          <label className="sd-filter-label"><span>Category</span><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(value => <option value={value} key={value}>{value}</option>)}</select></label>
          <label className="sd-filter-label"><span>Status</span><select aria-label="Filter by verification status" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option>Verified</option><option>Pending</option><option>Rejected</option></select></label>
          {(query || category !== 'all' || status !== 'all') && <button type="button" className="sd-clear-button" onClick={() => { setQuery(''); setCategory('all'); setStatus('all') }}>Clear filters</button>}
        </div>

        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead><tr><th scope="col">Document name</th><th scope="col">Category</th><th scope="col">File type</th><th scope="col">Upload date</th><th scope="col">Verification</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {loading && !snapshot ? <tr><td colSpan="6"><div className="sd-empty-state" role="status">Loading your documents…</div></td></tr>
                : restricted ? <tr><td colSpan="6"><div className="sd-empty-state"><span><FiShield aria-hidden="true" /></span><h3>Access is restricted</h3><p>Document access is controlled by your institution.</p></div></td></tr>
                  : filteredDocuments.length === 0 ? <tr><td colSpan="6"><div className="sd-empty-state"><span><FiFileText aria-hidden="true" /></span><h3>{documents.length ? 'No documents match these filters' : 'No documents available'}</h3><p>{documents.length ? 'Try a different search or clear the selected filters.' : 'When documents are assigned to your account, they will appear here.'}</p></div></td></tr>
                    : pageDocuments.map(doc => <tr key={doc.id}>
                      <td><div className="sd-document-name"><span className="sd-file-icon"><FiFileText aria-hidden="true" /></span><span><strong>{doc.name}</strong>{doc.fileName && doc.fileName !== doc.name && <small>{doc.fileName}</small>}</span></div></td>
                      <td>{doc.type || 'Other'}</td>
                      <td>{doc.fileName?.split('.').pop()?.toUpperCase() || '—'}</td>
                      <td>{dateValue(doc.uploadDate)}</td>
                      <td><span className={`sd-status sd-status--${String(doc.status || 'Pending').toLowerCase()}`}><i aria-hidden="true" />{doc.status || 'Pending'}</span></td>
                      <td><div className="sd-actions">{doc.fileUrl ? <><a className="sd-action" href={doc.fileUrl} target="_blank" rel="noreferrer" aria-label={`View ${doc.name}`}><FiEye aria-hidden="true" /> View</a><a className="sd-action" href={doc.fileUrl} download={doc.fileName || doc.name} aria-label={`Download ${doc.name}`}><FiDownload aria-hidden="true" /> Download</a></> : <span className="sd-no-file" title="No file is attached to this record">File unavailable</span>}</div></td>
                    </tr>)}
            </tbody>
          </table>
        </div>
        {!loading && !restricted && <Pagination currentPage={currentPage} totalPages={pageCount} pageSize={pageSize} onPageChange={setPage} recordCount={filteredDocuments.length} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel={filteredDocuments.length === 1 ? 'document' : 'documents'} />}
      </section>
    </main>
  )
}
