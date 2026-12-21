import { useId } from 'react'
import { subscriptionToday, pastDateMessage } from './subscriptionCalendar.js'

function DateField({ label, name, value, min, onChange, error }) {
  const id = useId()
  return (
    <label htmlFor={id}>
      <span>{label} <b aria-hidden="true">*</b></span>
      <input id={id} name={name} type="date" value={value} min={min || undefined} required
        onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined} />
      {error && <small id={id + '-error'} className="platform-subscriptions__field-error" role="alert">{error}</small>}
    </label>
  )
}

export default function SubscriptionDates({ form: { startDate, endDate }, creating, onChange, errors = {} }) {
  const today = creating ? subscriptionToday() : ''
  const endMin = startDate > today ? startDate : today
  return <>
    <DateField label="Start date" name="startDate" value={startDate} min={today} onChange={onChange}
      error={startDate && startDate < today ? pastDateMessage : errors.startDate} />
    <DateField label="End date" name="endDate" value={endDate} min={endMin} onChange={onChange}
      error={endDate && endDate < today ? pastDateMessage : endDate && endDate < startDate ? 'End date cannot be before the start date.' : errors.endDate} />
  </>
}
