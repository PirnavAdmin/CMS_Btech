import { useState } from 'react'
import { Bell, Send } from 'lucide-react'
import { globalSettingsApi } from '../../api/apiEndpoints.js'
import { showError, showSuccess } from '../../utils/toast.js'
import PolicySettingsShell from './PolicySettingsShell.jsx'

const DEFAULTS = {
  enableAttendanceShortageAlerts: true,
  enableFeeDueReminders: true,
  enableExamResultAlerts: true,
  enableParentAlerts: true,
  preferredChannel: 'Email & SMS',
  alertSenderName: 'Academic Office',
  supportContactEmail: '',
}

const normalize = (data) => ({
  enableAttendanceShortageAlerts: Boolean(data?.enableAttendanceShortageAlerts ?? DEFAULTS.enableAttendanceShortageAlerts),
  enableFeeDueReminders: Boolean(data?.enableFeeDueReminders ?? DEFAULTS.enableFeeDueReminders),
  enableExamResultAlerts: Boolean(data?.enableExamResultAlerts ?? DEFAULTS.enableExamResultAlerts),
  enableParentAlerts: Boolean(data?.enableParentAlerts ?? DEFAULTS.enableParentAlerts),
  preferredChannel: String(data?.preferredChannel || DEFAULTS.preferredChannel),
  alertSenderName: String(data?.alertSenderName ?? DEFAULTS.alertSenderName),
  supportContactEmail: String(data?.supportContactEmail ?? DEFAULTS.supportContactEmail),
})

const validateNotificationPolicy = (v) => {
  if (!String(v.alertSenderName || '').trim()) {
    return 'Alert Sender Display Name is required.'
  }
  const email = String(v.supportContactEmail || '').trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Support / Helpdesk Reply-To Email must be a valid email address.'
  }
  return ''
}

export default function CollegeNotificationPolicySettings() {
  const [testEmail, setTestEmail] = useState('')
  const [testEmailError, setTestEmailError] = useState('')
  const [sendingTest, setSendingTest] = useState(false)

  const handleSendTest = async (values) => {
    const target = String(testEmail || values.supportContactEmail || '').trim()
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      const msg = 'Enter a valid recipient email address to send a test email.'
      setTestEmailError(msg)
      showError(msg)
      return
    }
    setTestEmailError('')
    setSendingTest(true)
    try {
      const res = await globalSettingsApi.sendTestEmail({
        recipientEmail: target,
        senderName: values.alertSenderName || 'Academic Office',
      })
      showSuccess(res?.message || `Test email sent to ${target}.`)
    } catch (err) {
      showError(err?.message || 'Unable to send test email.')
    } finally {
      setSendingTest(false)
    }
  }

  return (
    <PolicySettingsShell
      title="Notification & Parent Alert Settings"
      subtitle="Configure automated attendance shortage, fee reminder, exam result alerts, and parent notifications."
      cardTitle="Alert Channels & Triggers"
      cardDescription="Controls institution-wide automated email/SMS alerts sent to students and registered parents."
      icon={Bell}
      defaults={DEFAULTS}
      normalize={normalize}
      validate={validateNotificationPolicy}
      loadPolicy={globalSettingsApi.getNotificationPolicy}
      savePolicy={globalSettingsApi.saveNotificationPolicy}
      saveLabel="Save Notification Policy"
      entityName="Notification & Parent Alert Policy"
      renderFields={({ values, setValues }) => (
        <>
          <label className="ns-checkbox-field" htmlFor="notif-attendance">
            <input id="notif-attendance" type="checkbox" checked={Boolean(values.enableAttendanceShortageAlerts)}
              onChange={e => setValues(prev => ({ ...prev, enableAttendanceShortageAlerts: e.target.checked }))} />
            <span>Send automated attendance shortage alerts</span>
          </label>

          <label className="ns-checkbox-field" htmlFor="notif-fee">
            <input id="notif-fee" type="checkbox" checked={Boolean(values.enableFeeDueReminders)}
              onChange={e => setValues(prev => ({ ...prev, enableFeeDueReminders: e.target.checked }))} />
            <span>Send automated fee due reminders</span>
          </label>

          <label className="ns-checkbox-field" htmlFor="notif-exam">
            <input id="notif-exam" type="checkbox" checked={Boolean(values.enableExamResultAlerts)}
              onChange={e => setValues(prev => ({ ...prev, enableExamResultAlerts: e.target.checked }))} />
            <span>Send exam schedule &amp; result publication alerts</span>
          </label>

          <label className="ns-checkbox-field" htmlFor="notif-parent">
            <input id="notif-parent" type="checkbox" checked={Boolean(values.enableParentAlerts)}
              onChange={e => setValues(prev => ({ ...prev, enableParentAlerts: e.target.checked }))} />
            <span>CC / notify registered parent contact on critical alerts</span>
          </label>

          <label htmlFor="notif-channel">
            <span>Preferred Notification Channel *</span>
            <select id="notif-channel" value={values.preferredChannel}
              onChange={e => setValues(prev => ({ ...prev, preferredChannel: e.target.value }))}>
              <option value="Email & SMS">Email &amp; SMS</option>
              <option value="Email Only">Email Only</option>
              <option value="SMS Only">SMS Only</option>
            </select>
            <small className="ns-muted">Default delivery channel for automated college notifications.</small>
          </label>

          <label htmlFor="notif-sender">
            <span>Alert Sender Display Name *</span>
            <input id="notif-sender" type="text" maxLength={100} value={values.alertSenderName}
              onChange={e => setValues(prev => ({ ...prev, alertSenderName: e.target.value }))} />
            <small className="ns-muted">Sender name shown in student &amp; parent notification headers.</small>
          </label>

          <label className="ns-form-wide" htmlFor="notif-support-email">
            <span>Support / Helpdesk Reply-To Email</span>
            <input id="notif-support-email" type="email" maxLength={150} value={values.supportContactEmail}
              placeholder="e.g. academics@college.edu.in"
              onChange={e => setValues(prev => ({ ...prev, supportContactEmail: e.target.value }))} />
            <small className="ns-muted">Optional college helpdesk email displayed in automated alert footers.</small>
          </label>

          <div className="ns-form-wide" style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid var(--border)' }}>
            <label htmlFor="notif-test-email" style={{ flex: '1 1 240px', margin: 0 }}>
              <span>Verify SMTP Delivery (Test Email)</span>
              <input id="notif-test-email" type="email" maxLength={150}
                value={testEmail}
                placeholder={values.supportContactEmail || 'Enter email to receive a test alert'}
                onChange={e => { setTestEmail(e.target.value); if (testEmailError) setTestEmailError('') }} />
            </label>
            <button type="button" className="erp-btn erp-btn--secondary" disabled={sendingTest}
              onClick={() => handleSendTest(values)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '40px' }}>
              <Send size={15} />
              {sendingTest ? 'Sending…' : 'Send Test Email'}
            </button>
            {testEmailError && <small className="ns-muted" role="alert" style={{ flexBasis: '100%', color: 'var(--danger, #b42318)', fontWeight: 600 }}>{testEmailError}</small>}
          </div>
        </>
      )}
    />
  )
}
