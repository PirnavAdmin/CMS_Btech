import { useState } from 'react'
import { FiDownload, FiFileText } from 'react-icons/fi'
import { announcementsApi } from '../api/apiEndpoints'
import { downloadServerExport } from '../utils/exportUtils'
import './AnnouncementPdfDownload.css'

export default function AnnouncementPdfDownload({ id, collegeId, file }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!file) return null

  const download = async () => {
    setBusy(true)
    setError('')
    try {
      downloadServerExport(await announcementsApi.downloadPdf(id, collegeId), file.fileName)
    } catch (failure) {
      setError(failure.message || 'Could not download the PDF. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="announcement-pdf">
    <div className="announcement-pdf__file"><FiFileText aria-hidden="true" /><strong>{file.fileName}</strong></div>
    <button type="button" disabled={busy} onClick={download}><FiDownload aria-hidden="true" /> {busy ? 'Downloading…' : 'Download PDF'}</button>
    {error && <p role="alert">{error}</p>}
  </div>
}
