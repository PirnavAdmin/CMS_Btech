import { useId } from 'react'

// Keep in sync with SubscriptionService.Normalize.
const planNamePattern = /^ *[\p{L}][\p{L}\p{M}\p{Nd} -]*$/u

export default function PlanNameField({ value, onChange, requiredError }) {
  const id = useId()
  const trimmed = String(value || '').trim()
  const error = trimmed && !planNamePattern.test(trimmed)
    ? 'Start with a letter. Use only letters, digits, spaces, and hyphens.'
    : trimmed && trimmed.length < 2
      ? 'Plan name must be at least 2 characters.'
      : requiredError || ''

  return (
    <label htmlFor={id}>
      <span>Plan name <b aria-hidden="true">*</b></span>
      <input id={id} name="planName" value={value} onChange={onChange}
        ref={input => { input?.setCustomValidity(error) }}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}
        minLength={2} maxLength={120} placeholder="e.g. Growth" required />
      {error && <small id={id + '-error'} role="alert" className="platform-subscriptions__field-error">{error}</small>}
    </label>
  )
}
