import { useCallback, useEffect, useState } from 'react'
import { FiCheckCircle, FiDollarSign, FiDownload, FiEdit2, FiSearch, FiUploadCloud } from 'react-icons/fi'
import ViewDialog from '../../components/ViewDialog'
import { academicYearApi, feeReimbursementApi } from '../../api/apiEndpoints'
import { downloadServerExport } from '../../utils/exportUtils'

const money = v => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const STATUS_BADGE = {
  VERIFIED: 'fm-badge fm-badge--published',
  APPROVED: 'fm-badge fm-badge--published',
  PENDING: 'fm-badge fm-badge--warning',
  REJECTED: 'fm-badge fm-badge--danger',
}

const formatError = (err, fallback) => {
  if (err?.code === 'MIGRATION_REQUIRED' || err?.status === 503) {
    return 'Fee reimbursement table is not yet initialized. Apply Backend/Database/simple_student_fee_reimbursement_migration.sql first.'
  }
  return err?.message || fallback
}

export default function FeeReimbursementUpload({
  collegeId,
  canCreate = false,
  canEdit = false,
}) {
  const [academicYears, setAcademicYears] = useState([])
  const [academicYearId, setAcademicYearId] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [commitResult, setCommitResult] = useState(null)
  const [recordsData, setRecordsData] = useState({ items: [], totalCount: 0, page: 1, pageSize: 25 })
  const [filters, setFilters] = useState({ search: '', academicYearId: '', verificationStatus: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [statusDialog, setStatusDialog] = useState(null)
  const [receiptDialog, setReceiptDialog] = useState(null)

  const loadRecords = useCallback(async (page = 1) => {
    if (!collegeId) return
    setBusy(true)
    setError('')
    try {
      const data = await feeReimbursementApi.list({
        collegeId,
        academicYearId: filters.academicYearId || undefined,
        verificationStatus: filters.verificationStatus || undefined,
        search: filters.search || undefined,
        page,
        pageSize: 25,
      })
      setRecordsData(data || { items: [], totalCount: 0, page: 1, pageSize: 25 })
    } catch (err) {
      setError(formatError(err, 'Unable to load fee reimbursement records.'))
    } finally {
      setBusy(false)
    }
  }, [collegeId, filters])

  useEffect(() => {
    if (!collegeId) return
    academicYearApi.getAll({ collegeId }).then(rows => setAcademicYears(Array.isArray(rows) ? rows : [])).catch(() => {})
    loadRecords(1)
  }, [collegeId, loadRecords])

  const handleDownloadTemplate = async format => {
    if (!collegeId) { setError('Select a college first.'); return }
    setError('')
    try {
      const res = await feeReimbursementApi.downloadTemplate(collegeId, format)
      downloadServerExport(res, `fee-reimbursement-template.${format}`)
    } catch (err) {
      setError(formatError(err, 'Unable to download template.'))
    }
  }

  const handlePreview = async () => {
    if (!file) { setError('Select a .xlsx or .csv file first.'); return }
    setBusy(true)
    setError('')
    setCommitResult(null)
    try {
      const data = await feeReimbursementApi.preview({
        collegeId,
        academicYearId: academicYearId || undefined,
        file,
      })
      setPreview(data)
    } catch (err) {
      setPreview(null)
      setError(formatError(err, 'Unable to validate reimbursement file.'))
    } finally {
      setBusy(false)
    }
  }

  const handleCommit = async () => {
    if (!file || !preview || !(preview.validRows > 0)) return
    setBusy(true)
    setError('')
    try {
      const data = await feeReimbursementApi.commit({
        collegeId,
        academicYearId: academicYearId || undefined,
        file,
      })
      setCommitResult(data)
      setPreview(null)
      await loadRecords(1)
    } catch (err) {
      setError(formatError(err, 'Unable to save reimbursement records.'))
    } finally {
      setBusy(false)
    }
  }

  const submitStatusUpdate = async event => {
    event.preventDefault()
    if (!statusDialog) return
    setBusy(true)
    setError('')
    try {
      await feeReimbursementApi.updateStatus(statusDialog.reimbursementId, {
        collegeId,
        verificationStatus: statusDialog.verificationStatus,
        approvedReimbursementAmount: Number(statusDialog.approvedReimbursementAmount || 0),
        remarks: statusDialog.remarks || undefined,
      })
      setStatusDialog(null)
      await loadRecords(recordsData.page || 1)
    } catch (err) {
      setError(formatError(err, 'Unable to update verification status.'))
    } finally {
      setBusy(false)
    }
  }

  const submitGovtReceipt = async event => {
    event.preventDefault()
    if (!receiptDialog) return
    setBusy(true)
    setError('')
    try {
      await feeReimbursementApi.recordGovernmentReceipt(receiptDialog.reimbursementId, {
        collegeId,
        receivedAmount: Number(receiptDialog.receivedAmount || 0),
        receiptReference: receiptDialog.receiptReference,
        receiptDate: receiptDialog.receiptDate || undefined,
        remarks: receiptDialog.remarks || undefined,
      })
      setReceiptDialog(null)
      await loadRecords(recordsData.page || 1)
    } catch (err) {
      setError(formatError(err, 'Unable to record government reimbursement receipt.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="fm-workspace">
        <div className="fm-workspace-heading">
          <div>
            <h2>Upload Fee Reimbursement List</h2>
            <p>Download the Excel template, fill student reimbursement details, preview validation, and save verified amounts for automatic admission fee calculation.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={() => handleDownloadTemplate('xlsx')}>
              <FiDownload /> Excel Template (.xlsx)
            </button>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={() => handleDownloadTemplate('csv')}>
              <FiDownload /> CSV Template (.csv)
            </button>
          </div>
        </div>

        {error && <p role="alert" className="fm-error-banner" style={{ marginBottom: 14 }}>{error}</p>}

        {commitResult && (
          <div className="fm-success-banner" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <FiCheckCircle />
            <span>{commitResult.message} (Duplicates skipped: {commitResult.duplicateRows}, Errors: {commitResult.errorRows})</span>
          </div>
        )}

        <div className="course-toolbar" style={{ marginBottom: 14 }}>
          <select
            aria-label="Default Academic Year"
            value={academicYearId}
            onChange={e => { setAcademicYearId(e.target.value); setPreview(null); setCommitResult(null) }}
          >
            <option value="">Use Academic Year from Excel</option>
            {academicYears.map(y => (
              <option key={y.academicYearId ?? y.id} value={y.academicYearId ?? y.id}>
                {y.academicYearName ?? y.year ?? y.name}
              </option>
            ))}
          </select>

          <input
            type="file"
            accept=".xlsx,.csv"
            aria-label="Choose Excel or CSV file"
            onChange={e => { setFile(e.target.files?.[0] || null); setPreview(null); setCommitResult(null) }}
          />

          <button type="button" className="erp-btn erp-btn--secondary" disabled={busy || !file} onClick={handlePreview}>
            <FiSearch /> {busy ? 'Validating...' : 'Preview & Validate'}
          </button>

          {canCreate && (
            <button
              type="button"
              className="erp-btn erp-btn--primary"
              disabled={busy || !file || !preview || !(preview.validRows > 0)}
              onClick={handleCommit}
            >
              <FiUploadCloud /> Save Valid Records{preview ? ` (${preview.validRows})` : ''}
            </button>
          )}
        </div>

        {preview && (
          <div style={{ marginTop: 12 }}>
            <p style={{ fontWeight: 600, marginBottom: 8 }}>
              Preview Summary ({preview.fileName}): Total {preview.totalRows} · Valid {preview.validRows} · Duplicates {preview.duplicateRows} · Errors {preview.errorRows}
            </p>
            <div className="fm-profile-table-wrap">
              <table className="fm-profile-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Status</th>
                    <th>Student Name</th>
                    <th>Hall Ticket / App No</th>
                    <th>Entrance Exam</th>
                    <th>Academic Year</th>
                    <th>Tuition Fee</th>
                    <th>Approved Reimbursement</th>
                    <th>Reference No</th>
                    <th>Verification</th>
                    <th>Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.length ? preview.rows.map(r => (
                    <tr key={r.rowNumber}>
                      <td>{r.rowNumber}</td>
                      <td>
                        <span className={r.status === 'VALID' ? 'fm-badge fm-badge--published' : r.status === 'DUPLICATE' ? 'fm-badge fm-badge--warning' : 'fm-badge fm-badge--danger'}>
                          {r.status}
                        </span>
                      </td>
                      <td>{r.studentName || '—'}</td>
                      <td>{r.hallTicketNo || '—'}</td>
                      <td>{r.entranceExam || '—'}</td>
                      <td>{r.academicYear || '—'}</td>
                      <td>{money(r.uploadedTuitionFee)}</td>
                      <td>{money(r.approvedReimbursementAmount)}</td>
                      <td>{r.reimbursementReferenceNo || '—'}</td>
                      <td>{r.verificationStatus}</td>
                      <td style={{ color: r.errors?.length ? '#b91c1c' : '#059669' }}>
                        {r.errors?.length ? r.errors.join('; ') : (r.planNote || 'Ready to save')}
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={11}>No data rows found in uploaded file.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="fm-workspace">
        <div className="fm-workspace-heading">
          <div>
            <h2>Uploaded Student Reimbursement Records</h2>
            <p>Track verification status and record separate government reimbursement receipts received by the college.</p>
          </div>
          <span className="fm-count-chip">{recordsData.totalCount || 0} Records</span>
        </div>

        <div className="course-toolbar" style={{ marginBottom: 12 }}>
          <input
            type="text"
            placeholder="Search student name, hall ticket, exam, ref no..."
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
          />
          <select value={filters.academicYearId} onChange={e => setFilters(f => ({ ...f, academicYearId: e.target.value }))}>
            <option value="">All Academic Years</option>
            {academicYears.map(y => (
              <option key={y.academicYearId ?? y.id} value={y.academicYearId ?? y.id}>
                {y.academicYearName ?? y.year ?? y.name}
              </option>
            ))}
          </select>
          <select value={filters.verificationStatus} onChange={e => setFilters(f => ({ ...f, verificationStatus: e.target.value }))}>
            <option value="">All Statuses</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="PENDING">PENDING</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => loadRecords(1)}>
            <FiSearch /> Filter
          </button>
        </div>

        <div className="fm-profile-table-wrap">
          <table className="fm-profile-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Hall Ticket / Exam</th>
                <th>Year</th>
                <th>Tuition Fee</th>
                <th>Approved Reimb.</th>
                <th>Govt Received</th>
                <th>Govt Pending</th>
                <th>Reference No</th>
                <th>Status</th>
                {canEdit && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {recordsData.items?.length ? recordsData.items.map(r => (
                <tr key={r.reimbursementId}>
                  <td><strong>{r.studentName}</strong>{r.admissionId ? <small style={{ display: 'block', color: '#059669' }}>Linked Admission #{r.admissionId}</small> : null}</td>
                  <td>{r.hallTicketNo}<small style={{ display: 'block' }}>{r.entranceExam}</small></td>
                  <td>{r.academicYearName}</td>
                  <td>{money(r.uploadedTuitionFee)}</td>
                  <td>{money(r.approvedReimbursementAmount)}</td>
                  <td style={{ color: '#059669', fontWeight: 700 }}>{money(r.governmentReceivedAmount)}</td>
                  <td style={{ color: r.pendingGovernmentReimbursement > 0 ? '#b45309' : '#059669', fontWeight: 700 }}>{money(r.pendingGovernmentReimbursement)}</td>
                  <td>{r.reimbursementReferenceNo || '—'}</td>
                  <td><span className={STATUS_BADGE[r.verificationStatus] || 'fm-badge'}>{r.verificationStatus}</span></td>
                  {canEdit && (
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="erp-btn erp-btn--secondary erp-btn--sm"
                        onClick={() => setStatusDialog({
                          reimbursementId: r.reimbursementId,
                          studentName: r.studentName,
                          verificationStatus: r.verificationStatus,
                          approvedReimbursementAmount: r.approvedReimbursementAmount,
                          remarks: r.remarks || '',
                        })}
                      >
                        <FiEdit2 /> Status
                      </button>
                      {r.pendingGovernmentReimbursement > 0 && (
                        <button
                          type="button"
                          className="erp-btn erp-btn--primary erp-btn--sm"
                          onClick={() => setReceiptDialog({
                            reimbursementId: r.reimbursementId,
                            studentName: r.studentName,
                            pending: r.pendingGovernmentReimbursement,
                            receivedAmount: String(r.pendingGovernmentReimbursement),
                            receiptReference: '',
                            receiptDate: new Date().toISOString().slice(0, 10),
                            remarks: '',
                          })}
                        >
                          <FiDollarSign /> Govt Receipt
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              )) : (
                <tr><td colSpan={canEdit ? 10 : 9}>No uploaded fee reimbursement records found yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {statusDialog && (
        <ViewDialog
          title={`Update Reimbursement Status — ${statusDialog.studentName}`}
          onClose={() => setStatusDialog(null)}
          showExport={false}
          hideFooter
          maxWidth="480px"
        >
          <form onSubmit={submitStatusUpdate} style={{ display: 'grid', gap: 12 }}>
            <label className="fs-field">
              <span>Verification Status</span>
              <select value={statusDialog.verificationStatus} onChange={e => setStatusDialog(s => ({ ...s, verificationStatus: e.target.value }))}>
                <option value="PENDING">PENDING</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </label>
            <label className="fs-field">
              <span>Approved Reimbursement Amount</span>
              <input type="number" step="0.01" min="0" value={statusDialog.approvedReimbursementAmount} onChange={e => setStatusDialog(s => ({ ...s, approvedReimbursementAmount: e.target.value }))} />
            </label>
            <label className="fs-field">
              <span>Remarks</span>
              <input value={statusDialog.remarks} onChange={e => setStatusDialog(s => ({ ...s, remarks: e.target.value }))} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setStatusDialog(null)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary" disabled={busy}>Save</button>
            </div>
          </form>
        </ViewDialog>
      )}

      {receiptDialog && (
        <ViewDialog
          title={`Record Government Reimbursement Receipt — ${receiptDialog.studentName}`}
          onClose={() => setReceiptDialog(null)}
          showExport={false}
          hideFooter
          maxWidth="480px"
        >
          <form onSubmit={submitGovtReceipt} style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, color: '#475569' }}>Pending Government Reimbursement: <strong>{money(receiptDialog.pending)}</strong></p>
            <label className="fs-field">
              <span>Received Amount</span>
              <input type="number" step="0.01" min="0.01" max={receiptDialog.pending} required value={receiptDialog.receivedAmount} onChange={e => setReceiptDialog(r => ({ ...r, receivedAmount: e.target.value }))} />
            </label>
            <label className="fs-field">
              <span>Treasury / NEFT / Sanction Reference</span>
              <input required value={receiptDialog.receiptReference} onChange={e => setReceiptDialog(r => ({ ...r, receiptReference: e.target.value }))} />
            </label>
            <label className="fs-field">
              <span>Receipt Date</span>
              <input type="date" value={receiptDialog.receiptDate} onChange={e => setReceiptDialog(r => ({ ...r, receiptDate: e.target.value }))} />
            </label>
            <label className="fs-field">
              <span>Remarks</span>
              <input value={receiptDialog.remarks} onChange={e => setReceiptDialog(r => ({ ...r, remarks: e.target.value }))} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setReceiptDialog(null)}>Cancel</button>
              <button type="submit" className="erp-btn erp-btn--primary" disabled={busy}>Record Receipt</button>
            </div>
          </form>
        </ViewDialog>
      )}
    </div>
  )
}
