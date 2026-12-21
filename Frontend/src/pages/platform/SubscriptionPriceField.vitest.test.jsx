import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import SubscriptionPriceField from './SubscriptionPriceField.jsx'

afterEach(cleanup)

function Form({ submit, initial = '' }) {
  const [value, setValue] = useState(initial)
  return <form onSubmit={event => { event.preventDefault(); submit(Number(value)) }}>
    <SubscriptionPriceField value={value} onChange={setValue} />
    <button>Save</button>
  </form>
}

test.each(['500026542362566666666666666666666666', '10000000000', '9999999999.999', '-1', '1e5', 'abc'])('rejects %s immediately and prevents saving the previous price', next => {
  const submit = vi.fn()
  render(<Form submit={submit} initial={125} />)
  const field = screen.getByRole('spinbutton', { name: 'Price (₹)' })
  fireEvent.change(field, { target: { value: next } })
  expect(field.value).toBe('125')
  expect(screen.getByRole('alert').textContent).toContain('₹9,999,999,999.99')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: '9999999999.99' } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(submit).toHaveBeenCalledWith(9999999999.99)
})

test('requires a price and accepts zero and fractional rupees', () => {
  const submit = vi.fn()
  render(<Form submit={submit} />)
  const field = screen.getByRole('spinbutton')
  expect(field.validity.valueMissing).toBe(true)
  fireEvent.change(field, { target: { value: '.' } })
  expect(field.checkValidity()).toBe(false)
  for (const value of ['.50', '0', '0.01', '49.95']) {
    fireEvent.change(field, { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(submit).toHaveBeenLastCalledWith(Number(value))
  }
})

test('steps by one paise at the maximum and across rupee boundaries', () => {
  const submit = vi.fn()
  render(<Form submit={submit} initial={9999999999.99} />)
  const field = screen.getByRole('spinbutton')
  expect(screen.queryByRole('button', { name: /increase price|decrease price/i })).toBeNull()
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(field.value).toBe('9999999999.99')
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('9999999999.98')
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(field.value).toBe('9999999999.99')
  fireEvent.change(field, { target: { value: '9999999998.99' } })
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(field.value).toBe('9999999999.00')
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('9999999998.99')
  fireEvent.change(field, { target: { value: '0.01' } })
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('0.00')
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('0.00')
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(field.value).toBe('0.01')
  expect(submit).not.toHaveBeenCalled()
})
