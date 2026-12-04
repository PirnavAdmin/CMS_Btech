import { useEffect, useState } from 'react'
import { FiDownload, FiEye } from 'react-icons/fi'
import { announcementsApi } from '../api/apiEndpoints'
import ViewDialog from './ViewDialog'

export function formatPdfBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return ''
  return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`
}

export default function AnnouncementPdfActions({
  announcementId,
  attachment,
  collegeId,
  manage = false,
  localFile = null,
  buttonClassName = '',
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [previewUrl, setPreviewUrl] = useState(null)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const fileName = localFile?.name || attachment?.fileName || attachment?.originalName || attachment?.name || 'examination-schedule.pdf'
  const canAccess = Boolean(localFile) || Boolean(announcementId && attachment)
  if (!canAccess) return null

  const openOrDownload = async preview => {
    setBusy(true)
    setError('')
    try {
      let url
      let downloadName = fileName
      if (localFile) {
        url = URL.createObjectURL(localFile)
      } else {
        const result = await announcementsApi.downloadAttachment(announcementId, {
          attachmentId: attachment?.attachmentId ?? attachment?.id,
          collegeId,
          disposition: preview ? 'inline' : 'attachment',
          manage,
        })
        url = URL.createObjectURL(result.blob)
        downloadName = result.fileName || fileName
      }

      if (preview) {
        setPreviewUrl(current => {
          if (current) URL.revokeObjectURL(current)
          return url
        })
        return
      }

      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = downloadName
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) {
      setError(reason?.message || 'Unable to load PDF attachment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="announcement-pdf-actions">
      <button type="button" className={buttonClassName} disabled={busy} onClick={() => openOrDownload(true)}>
        <FiEye aria-hidden="true" /> {busy ? 'Loading…' : 'Preview'}
      </button>
      <button type="button" className={buttonClassName} disabled={busy} onClick={() => openOrDownload(false)}>
        <FiDownload aria-hidden="true" /> Download
      </button>
      {error && <small role="alert">{error}</small>}
      {previewUrl && (
        <ViewDialog
          title={fileName}
          onClose={() => setPreviewUrl(null)}
          showExport={false}
          maxWidth="920px"
        >
          <iframe
            title={`Preview of ${fileName}`}
            src={previewUrl}
            style={{ width: '100%', height: '70vh', border: 0 }}
          />
        </ViewDialog>
      )}
    </span>
  )
}
