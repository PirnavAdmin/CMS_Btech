import { useEffect } from 'react'

/* Enforce consistent client-side checks even on older forms that use noValidate.
   Server validation remains authoritative; this prevents avoidable bad submits. */
export default function FormValidationGuard() {
  useEffect(() => {
    const emailPattern = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/
    const validate = (event) => {
      const form = event.target
      if (!(form instanceof HTMLFormElement) || form.dataset.validation === 'custom' || form.noValidate === false && !form.querySelector('[required]')) return
      const controls = Array.from(form.querySelectorAll('input, select, textarea')).filter((control) => !control.disabled && control.type !== 'hidden' && control.type !== 'button' && control.type !== 'submit')
      let firstInvalid = null
      for (const control of controls) {
        control.setCustomValidity('')
        const value = String(control.value || '').trim()
        const label = control.closest('label')?.innerText || control.labels?.[0]?.innerText || ''
        const required = control.required || /\*/.test(label)
        const isTextInput = control instanceof HTMLInputElement && !['checkbox', 'radio', 'file', 'number', 'date', 'datetime-local'].includes(control.type)
        const isIdentifier = isTextInput && /identifier|username|login|mobile.*id|id.*mobile|email.*mobile/i.test(`${control.name} ${control.id} ${label}`)
        const isEmail = isTextInput && !isIdentifier && (control.type === 'email' || (/\bemail\b/i.test(`${control.name} ${control.id} ${label}`) && !/mobile|id|identifier|username/i.test(`${control.name} ${control.id} ${label}`)))
        const mobilePattern = /^[6-9]\d{9}$/
        const idPattern = /^[A-Za-z0-9][A-Za-z0-9._/-]{1,}$/
        const message = required && !value
          ? 'This field is required.'
          : value && isEmail && !emailPattern.test(value)
            ? 'Enter a valid email address.'
            : value && isIdentifier && !(emailPattern.test(value) || mobilePattern.test(value) || idPattern.test(value))
              ? 'Enter a valid email, mobile number or ID.'
              : ''
        if (message) {
          control.setCustomValidity(message)
          firstInvalid ||= control
        }
      }
      const requiredSelect = Array.from(form.querySelectorAll('.searchable-select[data-required="true"][data-empty="true"]')).find((node) => !node.classList.contains('is-disabled'))
      if (requiredSelect) firstInvalid ||= requiredSelect.querySelector('button')
      if (!firstInvalid) return
      event.preventDefault()
      event.stopPropagation()
      if (firstInvalid instanceof HTMLInputElement || firstInvalid instanceof HTMLSelectElement || firstInvalid instanceof HTMLTextAreaElement) firstInvalid.reportValidity()
      else {
        firstInvalid.setAttribute('aria-invalid', 'true')
        firstInvalid.focus()
      }
    }
    document.addEventListener('submit', validate, true)
    return () => document.removeEventListener('submit', validate, true)
  }, [])
  return null
}
