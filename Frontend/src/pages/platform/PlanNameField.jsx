import { useId } from 'react'

// Keep in sync with SubscriptionService.Normalize.
const planNamePattern = /^ *[\p{L}\p{Nd}][\p{L}\p{M}\p{Nd} -]*$/u

export default function PlanNameField({ value, onChange, requiredError }) {
  const id = useId()
  const error = value && !planNamePattern.test(value)
    ? 'Start with a letter or digit. Use only letters, digits, spaces and hyphens.'
    : requiredError || ''

  return (
    <label htmlFor={id}>
      <span>Plan name <b aria-hidden="true">*</b></span>
      <input id={id} name="planName" value={value} onChange={onChange}
        ref={input => { input?.setCustomValidity(error) }}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}
        maxLength="120" placeholder="e.g. Growth" required />
      {error && <small id={id + '-error'} role="alert" className="platform-subscriptions__field-error">{error}</small>}
    </label>
  )
}
