import { useId, useRef, useState } from 'react'

// Matches SaveSubscriptionDto.MaximumUsers (positive whole number up to 100,000).
const maximumUsers = 100000
const rangeMessage = 'Enter a whole number from 1 to 100,000.'

export default function MaximumUsersField({ value, onChange, requiredError }) {
  const id = useId()
  const input = useRef(null)
  const [inputError, setError] = useState('')
  const error = inputError || requiredError
  const count = Number(value)

  function update(next) {
    const invalid = next !== '' && (!/^[1-9][0-9]{0,5}$/.test(next) || Number(next) > maximumUsers)
    const message = invalid ? rangeMessage : ''
    input.current.setCustomValidity(message)
    setError(message)
    if (!invalid) onChange(next)
  }

  function step(delta) {
    if (!Number.isFinite(count) || count < 1) {
      if (delta > 0) update('1')
      return
    }
    if (count > maximumUsers) {
      if (delta < 0) update(String(maximumUsers))
      return
    }
    const next = count + delta
    if (next >= 1 && next <= maximumUsers) update(String(next))
  }

  function handleKeyDown(event) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    step(event.key === 'ArrowUp' ? 1 : -1)
  }

  return (
    <div className="subscription-stepper">
      <label htmlFor={id}><span>Maximum users <b aria-hidden="true">*</b></span></label>
      <div className="subscription-stepper__control">
        <input ref={input} id={id} name="maximumUsers" type="text" inputMode="numeric" maxLength={6} required
          role="spinbutton" aria-valuemin={1} aria-valuemax={maximumUsers} aria-valuenow={value === '' ? undefined : count}
          value={value} onChange={event => update(event.target.value)} onKeyDown={handleKeyDown} placeholder="e.g. 500"
          aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined} />
        <button type="button" aria-label="Decrease maximum users" disabled={count <= 1} onClick={() => step(-1)}>&minus;</button>
        <button type="button" aria-label="Increase maximum users" disabled={count >= maximumUsers} onClick={() => step(1)}>+</button>
      </div>
      {error && <small id={id + '-error'} role="alert" className="platform-subscriptions__field-error">{error}</small>}
    </div>
  )
}
