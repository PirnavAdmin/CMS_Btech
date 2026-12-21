import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import MaximumUsersField from './MaximumUsersField.jsx'

afterEach(cleanup)

function Form({ submit }) {
  const [value, setValue] = useState('500')
  return <form onSubmit={event => { event.preventDefault(); submit(value) }}>
    <MaximumUsersField value={value} onChange={setValue} />
    <button>Save</button>
  </form>
}

test.each(['2147483648', '9999999999999999999999', '0', '-1', '1.5', '1e3', 'abc'])('rejects %s without submitting the previous limit', next => {
  const submit = vi.fn()
  render(<Form submit={submit} />)
  const field = screen.getByRole('spinbutton', { name: 'Maximum users' })
  fireEvent.change(field, { target: { value: next } })
  expect(field.value).toBe('500')
  expect(screen.getByRole('alert').textContent).toContain('1 to 2,147,483,647')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: '2147483647' } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(submit).toHaveBeenCalledWith('2147483647')
})

test('allows clearing the field and requires at least one user', () => {
  render(<Form submit={vi.fn()} />)
  const field = screen.getByRole('spinbutton')
  fireEvent.change(field, { target: { value: '' } })
  expect(field.validity.valueMissing).toBe(true)
  fireEvent.change(field, { target: { value: '1' } })
  expect(field.checkValidity()).toBe(true)
})

test('steps by one at both limits without submitting or exceeding the range', () => {
  const submit = vi.fn()
  render(<Form submit={submit} />)
  const field = screen.getByRole('spinbutton')
  const plus = screen.getByRole('button', { name: 'Increase maximum users' })
  const minus = screen.getByRole('button', { name: 'Decrease maximum users' })
  fireEvent.change(field, { target: { value: '2147483647' } })
  expect(plus.disabled).toBe(true)
  fireEvent.click(plus)
  fireEvent.click(minus)
  expect(field.value).toBe('2147483646')
  fireEvent.click(plus)
  expect(field.value).toBe('2147483647')
  fireEvent.change(field, { target: { value: '2147483648' } })
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('2147483646')
  expect(field.checkValidity()).toBe(true)
  fireEvent.change(field, { target: { value: '' } })
  fireEvent.click(plus)
  expect(field.value).toBe('1')
  expect(minus.disabled).toBe(true)
  fireEvent.keyDown(field, { key: 'ArrowDown' })
  expect(field.value).toBe('1')
  fireEvent.keyDown(field, { key: 'ArrowUp' })
  expect(field.value).toBe('2')
  expect(submit).not.toHaveBeenCalled()
})
