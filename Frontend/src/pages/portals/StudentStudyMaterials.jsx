import { useEffect, useState } from 'react'
import { FiBookOpen, FiCalendar, FiDownload, FiFileText, FiPlayCircle, FiSearch } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest, blobRequest } from '../../api/apiEndpoints'
import './student-study-materials.css'

const endpoint = API_BASE_URL + '/api/v1/student-portal/materials'
const pageSize = 10
const tabs = [
  { id: 'resources', label: 'Study Resources', icon: FiBookOpen },
  { id: 'ebooks', label: 'E-Books', icon: FiFileText },
  { id: 'reference', label: 'Reference Materials', icon: FiCalendar },
]
const columns = ['#', 'Subject', 'Subject Code', 'Material Title', 'Material Type', 'Description', 'Uploaded By', 'Upload Date', 'File Format', 'Action']
const filterOptions = [
  ['academicYear', 'Academic year', 'Academic Year'],
  ['semester', 'Semester', 'Semester'],
  ['subjectName', 'Subject', 'All Subjects'],
  ['format', 'File format', 'All Formats'],
]
const videoFormats = new Set(['MP4', 'WEBM', 'MOV', 'MKV'])
const noteFormats = new Set(['PDF', 'DOC', 'DOCX', 'TXT'])
const emptyFilters = {}

function normalizeMaterial(item) {
  const format = (item.fileType || item.fileName?.split('.').pop() || '').replace(/^\./, '').toUpperCase()
  const type = item.materialType || (videoFormats.has(format) ? 'Video Lecture' : 'Study Resource')
  const category = String(item.category || type).toLowerCase().replace(/[^a-z]/g, '')
  const tab = ['ebook', 'ebooks'].includes(category) ? 'ebooks'
    : ['reference', 'referencematerial', 'referencematerials'].includes(category) ? 'reference' : 'resources'
  return { ...item, format, type, tab }
}

function Metric({ icon: Icon, title, tone, value }) {
  return <article className={`ssm-metric ssm-metric--${tone}`}>
    <span className="ssm-metric-icon"><Icon aria-hidden="true" /></span>
    <span><small>{title}</small><strong>{value ?? '—'}</strong></span>
  </article>
}

export default function StudentStudyMaterials() {
  const [tab, setTab] = useState('resources')
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState(emptyFilters)
  const [page, setPage] = useState(1)
  const [downloading, setDownloading] = useState(null)
  const [downloadError, setDownloadError] = useState('')
  const activeTab = tabs.find(item => item.id === tab)

  useEffect(() => {
    let active = true
    async function loadMaterials() {
      const rows = []
      for (let index = 1; active; index++) {
        const response = await authenticatedRequest(`${endpoint}?page=${index}&pageSize=100`)
        if (!Array.isArray(response?.data)) throw new Error('The study materials API returned an invalid response.')
        rows.push(...response.data.map(normalizeMaterial))
        if (!response.pagination?.hasMore || response.data.length === 0) break
      }
      if (active) setResult({ attempt, rows })
    }
    loadMaterials().catch(error => {
      if (active) setResult({ attempt, error: error.message || 'Study materials could not be loaded.' })
    })
    return () => { active = false }
  }, [attempt])

  async function download(row) {
    if (downloading !== null) return
    setDownloading(row.materialId)
    setDownloadError('')
    try {
      const { blob } = await blobRequest(`${endpoint}/${encodeURIComponent(row.materialId)}/file`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = row.fileName || 'study-material'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setDownloadError(error.message || 'The file could not be downloaded.')
    } finally {
      setDownloading(null)
    }
  }

  const current = result?.attempt === attempt ? result : null
  const rows = current?.rows || []
  const matches = rows.filter(row =>
    (tab === 'resources' || row.tab === tab) &&
    filterOptions.every(([key]) => !filters[key] || row[key] === filters[key]) &&
    (!filters.search || [row.subjectName, row.subjectCode, row.title].some(value =>
      String(value || '').toLowerCase().includes(filters.search)
    ))
  )
  const lastPage = Math.max(1, Math.ceil(matches.length / pageSize))
  const offset = (Math.min(page, lastPage) - 1) * pageSize
  const visible = matches.slice(offset, offset + pageSize)
  const metrics = [
    [FiFileText, 'Total Resources', 'blue', rows.length],
    [FiPlayCircle, 'Video Lectures', 'purple', rows.filter(row => videoFormats.has(row.format)).length],
    [FiBookOpen, 'Notes & PDFs', 'green', rows.filter(row => noteFormats.has(row.format)).length],
    [FiCalendar, 'Reference Materials', 'orange', rows.filter(row => row.tab === 'reference').length],
  ]

  function applyFilters(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setFilters({ ...values, search: String(values.search || '').trim().toLowerCase() })
    setPage(1)
  }

  return <main className="portal-page student-dashboard student-study-materials">
    <header className="ssm-heading"><span className="ssm-heading-icon"><FiBookOpen aria-hidden="true" /></span><div><h1>Study Materials</h1><p>Find and download resources shared by your faculty.</p></div></header>

    <form className="ssm-toolbar" onSubmit={applyFilters} onReset={() => { setFilters(emptyFilters); setPage(1) }}>
      <label className="ssm-search"><FiSearch aria-hidden="true" /><span className="ssm-sr-only">Search study materials</span><input name="search" type="search" placeholder="Search by Subject, Material Title or Subject Code" disabled={!current?.rows} /></label>
      {filterOptions.map(([key, label, placeholder]) => {
        const options = [...new Set(rows.map(row => row[key]).filter(Boolean))].sort()
        return <label key={key}><span className="ssm-sr-only">{label}</span>
          <select name={key} disabled={!options.length} defaultValue="">
            <option value="">{placeholder}</option>
            {options.map(option => <option key={option}>{option}</option>)}
          </select>
        </label>
      })}
      <button className="ssm-search-button" type="submit" disabled={!current?.rows}><FiSearch aria-hidden="true" /> Search</button>
      <button className="ssm-clear-button" type="reset" disabled={!current?.rows}>Clear</button>
    </form>

    <section className="ssm-metrics" aria-label="Study material summary">
      {metrics.map(([icon, title, tone, value]) => <Metric key={title} icon={icon} title={title} tone={tone} value={current?.rows ? value : null} />)}
    </section>
    <nav className="ssm-tabs" role="tablist" aria-label="Study material categories">
      {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setPage(1) }}><Icon aria-hidden="true" />{label}</button>)}
    </nav>

    {downloadError && <p role="alert">{downloadError}</p>}
    <section className="ssm-panel" role="tabpanel" aria-label={activeTab.label}>
      <div className="ssm-table-scroll"><table><thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>{visible.length ? visible.map((row, index) => <tr key={row.materialId}>
          <td>{offset + index + 1}</td><td>{row.subjectName}</td><td>{row.subjectCode}</td><td>{row.title}</td>
          <td>{row.type}</td><td>{row.description || '—'}</td><td>{row.uploadedBy}</td><td>{row.uploadedAt}</td><td>{row.format || '—'}</td>
          <td><button className="ssm-clear-button" type="button" onClick={() => download(row)} disabled={downloading !== null}><FiDownload aria-hidden="true" /> {downloading === row.materialId ? 'Downloading…' : 'Download'}</button></td>
        </tr>) : <tr><td colSpan={columns.length}>
          <div className="ssm-empty">
            {!current ? <strong role="status">Loading study materials…</strong> : current.error
              ? <><strong role="alert">{current.error}</strong><button className="ssm-clear-button" type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></>
              : <strong role="status">{rows.length && tab === 'resources' ? 'No materials match your filters.' : `No ${activeTab.label.toLowerCase()} are available for your section.`}</strong>}
          </div>
        </td></tr>}</tbody>
      </table></div>
      <footer className="ssm-table-footer"><span>{current?.rows ? `${matches.length} materials` : '—'}</span><div>
        <button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button>
        <button type="button" disabled={page >= lastPage} onClick={() => setPage(value => value + 1)}>Next</button>
      </div></footer>
    </section>
    <aside className="ssm-information"><span className="ssm-info-icon" aria-hidden="true">i</span><div><strong>Important Information</strong><ul><li>Study materials are provided by authorized faculty.</li><li>Materials are organized subject-wise and semester-wise.</li><li>Use downloaded materials for academic purposes.</li><li>Contact the respective faculty if any material is missing.</li></ul></div></aside>
  </main>
}
