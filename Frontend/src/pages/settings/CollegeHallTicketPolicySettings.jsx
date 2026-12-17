import { FileCheck2 } from 'lucide-react'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import PolicySettingsShell from './PolicySettingsShell.jsx'

const DEFAULTS = {
  blockHallTicketOnFeeDues: true,
  allowedFeeDueGraceAmount: 0,
  blockHallTicketOnLowAttendance: true,
  hallTicketSignatoryTitle: 'Controller of Examinations',
  certificateSignatoryTitle: 'Principal',
}

const normalize = (data) => ({
  blockHallTicketOnFeeDues: Boolean(data?.blockHallTicketOnFeeDues ?? DEFAULTS.blockHallTicketOnFeeDues),
  allowedFeeDueGraceAmount: Number(data?.allowedFeeDueGraceAmount ?? DEFAULTS.allowedFeeDueGraceAmount),
  blockHallTicketOnLowAttendance: Boolean(data?.blockHallTicketOnLowAttendance ?? DEFAULTS.blockHallTicketOnLowAttendance),
  hallTicketSignatoryTitle: String(data?.hallTicketSignatoryTitle ?? DEFAULTS.hallTicketSignatoryTitle),
  certificateSignatoryTitle: String(data?.certificateSignatoryTitle ?? DEFAULTS.certificateSignatoryTitle),
})

const numOrBlank = (val) => (val === '' ? '' : Number(val))

const validateHallTicketPolicy = (v) => {
  if (v.allowedFeeDueGraceAmount === '' || !Number.isFinite(Number(v.allowedFeeDueGraceAmount)) || v.allowedFeeDueGraceAmount < 0 || v.allowedFeeDueGraceAmount > 100000) {
    return 'Allowed Fee Due Grace Amount must be between ₹0 and ₹1,00,000.'
  }
  if (!String(v.hallTicketSignatoryTitle || '').trim()) {
    return 'Hall Ticket / Grade Memo Signatory Title is required.'
  }
  if (!String(v.certificateSignatoryTitle || '').trim()) {
    return 'Bonafide / TC / Study Certificate Signatory Title is required.'
  }
  return ''
}

export default function CollegeHallTicketPolicySettings() {
  return (
    <PolicySettingsShell
      title="Hall Ticket & Certificate Clearance"
      subtitle="Control exam hall ticket eligibility gates and official signatory titles on college documents."
      cardTitle="Clearance & Signatory Rules"
      cardDescription="Enforces automatic fee and attendance clearance before hall ticket download and sets official signatories."
      icon={FileCheck2}
      defaults={DEFAULTS}
      normalize={normalize}
      validate={validateHallTicketPolicy}
      loadPolicy={globalSettingsApi.getHallTicketPolicy}
      savePolicy={globalSettingsApi.saveHallTicketPolicy}
      saveLabel="Save Clearance Policy"
      entityName="Hall Ticket & Certificate Clearance Policy"
      renderFields={({ values, setValues }) => (
        <>
          <label className="ns-checkbox-field" htmlFor="ht-block-fee">
            <input id="ht-block-fee" type="checkbox" checked={Boolean(values.blockHallTicketOnFeeDues)}
              onChange={e => setValues(prev => ({ ...prev, blockHallTicketOnFeeDues: e.target.checked }))} />
            <span>Block exam hall ticket download when fee dues are pending</span>
          </label>

          <label className="ns-checkbox-field" htmlFor="ht-block-attendance">
            <input id="ht-block-attendance" type="checkbox" checked={Boolean(values.blockHallTicketOnLowAttendance)}
              onChange={e => setValues(prev => ({ ...prev, blockHallTicketOnLowAttendance: e.target.checked }))} />
            <span>Block exam hall ticket download when attendance is below eligibility</span>
          </label>

          <label className="ns-form-wide" htmlFor="ht-fee-grace">
            <span>Allowed Fee Due Grace Amount (₹)</span>
            <input id="ht-fee-grace" type="number" min={0} max={100000} step="0.01" value={values.allowedFeeDueGraceAmount}
              onChange={e => setValues(prev => ({ ...prev, allowedFeeDueGraceAmount: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Dues up to this amount still allow hall ticket download (0 = strict clearance).</small>
          </label>

          <label htmlFor="ht-signatory">
            <span>Hall Ticket / Grade Memo Signatory Title *</span>
            <input id="ht-signatory" type="text" maxLength={100} value={values.hallTicketSignatoryTitle}
              onChange={e => setValues(prev => ({ ...prev, hallTicketSignatoryTitle: e.target.value }))} />
            <small className="ns-muted">Printed signature designation on exam hall tickets and grade memos.</small>
          </label>

          <label htmlFor="ht-cert-signatory">
            <span>Bonafide / TC / Study Certificate Signatory Title *</span>
            <input id="ht-cert-signatory" type="text" maxLength={100} value={values.certificateSignatoryTitle}
              onChange={e => setValues(prev => ({ ...prev, certificateSignatoryTitle: e.target.value }))} />
            <small className="ns-muted">Printed signature designation on official student certificates.</small>
          </label>
        </>
      )}
    />
  )
}
