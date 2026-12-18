import { Receipt } from 'lucide-react'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import PolicySettingsShell from './PolicySettingsShell.jsx'

const DEFAULTS = {
  lateFeeGraceDays: 7,
  lateFeePerDay: 50,
  allowPartialPayment: true,
  receiptFooterNote: 'System-generated receipt. Valid without physical signature.',
}

const normalize = (data) => ({
  lateFeeGraceDays: Number(data?.lateFeeGraceDays ?? DEFAULTS.lateFeeGraceDays),
  lateFeePerDay: Number(data?.lateFeePerDay ?? DEFAULTS.lateFeePerDay),
  allowPartialPayment: Boolean(data?.allowPartialPayment ?? DEFAULTS.allowPartialPayment),
  receiptFooterNote: String(data?.receiptFooterNote ?? DEFAULTS.receiptFooterNote),
})

const numOrBlank = (val) => (val === '' ? '' : Number(val))

const validateFeePolicy = (v) => {
  if (v.lateFeeGraceDays === '' || !Number.isFinite(Number(v.lateFeeGraceDays)) || v.lateFeeGraceDays < 0 || v.lateFeeGraceDays > 90) {
    return 'Late Fee Grace Period (Days) must be between 0 and 90.'
  }
  if (v.lateFeePerDay === '' || !Number.isFinite(Number(v.lateFeePerDay)) || v.lateFeePerDay < 0 || v.lateFeePerDay > 10000) {
    return 'Late Fee Charge Per Day must be between ₹0 and ₹10,000.'
  }
  return ''
}

export default function CollegeFeePolicySettings() {
  return (
    <PolicySettingsShell
      title="Fee & Receipt Policy"
      subtitle="Configure late-fee grace periods, daily penalty charges, partial payments, and receipt footer text."
      cardTitle="Fee & Receipt Rules"
      cardDescription="Applied to student fee ledgers, overdue penalty calculation, and printed payment receipts."
      icon={Receipt}
      defaults={DEFAULTS}
      normalize={normalize}
      validate={validateFeePolicy}
      loadPolicy={globalSettingsApi.getFeePolicy}
      savePolicy={globalSettingsApi.saveFeePolicy}
      saveLabel="Save Fee Policy"
      entityName="Fee & Receipt Policy"
      renderFields={({ values, setValues }) => (
        <>
          <label htmlFor="fee-grace-days">
            <span>Late Fee Grace Period (Days) *</span>
            <input id="fee-grace-days" type="number" min={0} max={90} value={values.lateFeeGraceDays}
              onChange={e => setValues(prev => ({ ...prev, lateFeeGraceDays: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Days after due date before late-fee penalty applies.</small>
          </label>

          <label htmlFor="fee-per-day">
            <span>Late Fee Charge Per Day (₹) *</span>
            <input id="fee-per-day" type="number" min={0} max={10000} step="0.01" value={values.lateFeePerDay}
              onChange={e => setValues(prev => ({ ...prev, lateFeePerDay: numOrBlank(e.target.value) }))} />
            <small className="ns-muted">Daily overdue penalty amount charged after grace days.</small>
          </label>

          <label className="ns-checkbox-field ns-form-wide" htmlFor="fee-partial-payment">
            <input id="fee-partial-payment" type="checkbox" checked={Boolean(values.allowPartialPayment)}
              onChange={e => setValues(prev => ({ ...prev, allowPartialPayment: e.target.checked }))} />
            <span>Allow partial / installment fee payments</span>
          </label>

          <label className="ns-form-wide" htmlFor="fee-receipt-footer">
            <span>Official Receipt Footer Note</span>
            <input id="fee-receipt-footer" type="text" maxLength={300} value={values.receiptFooterNote}
              onChange={e => setValues(prev => ({ ...prev, receiptFooterNote: e.target.value }))} />
            <small className="ns-muted">Printed at the bottom of generated student fee receipts (max 300 characters).</small>
          </label>
        </>
      )}
    />
  )
}
