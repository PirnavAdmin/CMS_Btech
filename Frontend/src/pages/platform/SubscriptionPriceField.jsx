import { useId, useRef, useState } from 'react'

// SaveSubscriptionDto.Price allows ten whole digits and two decimal places.
const pricePattern = /^(?:[0-9]{1,10}(?:\.[0-9]{0,2})?|\.[0-9]{1,2})$/
const priceError = 'Enter a price from ₹0 to ₹9,999,999,999.99 with up to two decimal places.'

const maxPaise = 999_999_999_999

function toPaise(value) {
  const [rupees, fraction = ''] = String(value || '').split('.')
  const whole = Number(rupees) || 0
  const cents = Number(fraction.slice(0, 2).padEnd(2, '0')) || 0
  return whole * 100 + cents
}

export default function SubscriptionPriceField({ value, onChange, requiredError }) {
  const id = useId()
  const [inputError, setError] = useState('')
  const error = inputError || requiredError

  const input = useRef(null)
  const paise = toPaise(value)

  function update(next) {
    const valid = next === '' || pricePattern.test(next)
    const message = valid ? '' : priceError
    input.current.setCustomValidity(message)
    setError(message)
    // Allow a leading decimal point while typing, but never submit it alone.
    if (valid || next === '.') onChange(next)
  }

  function step(delta) {
    const next = paise + delta
    if (next < 0 || next > maxPaise) return
    update(Math.floor(next / 100) + '.' + String(next % 100).padStart(2, '0'))
  }

  function handleKeyDown(event) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    step(event.key === 'ArrowUp' ? 1 : -1)
  }

  return (
    <div className="subscription-stepper">
      <label htmlFor={id}><span>Price (₹) <b aria-hidden="true">*</b></span></label>
      <input ref={input} id={id} name="price" type="text" inputMode="decimal" maxLength={13} required
        role="spinbutton" aria-valuemin={0} aria-valuemax={maxPaise / 100}
        aria-valuenow={value === '' || value === '.' ? undefined : paise / 100}
        value={value} onChange={event => update(event.target.value)} onKeyDown={handleKeyDown}
        placeholder="0.00" aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined} />
      {error && <small id={id + '-error'} role="alert" className="platform-subscriptions__field-error">{error}</small>}
    </div>
  )
}
