import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import PlanNameField from './PlanNameField.jsx'

afterEach(cleanup)

function Form({ submit }) {
  const [value, setValue] = useState('')
  return <form onSubmit={event => { event.preventDefault(); submit(value) }}>
    <PlanNameField value={value} onChange={event => setValue(event.target.value)} />
    <button>Save</button>
  </form>
}

test.each(['sagdh56565#@#$@$%#667', 'Growth!', '   ', '---'])('flags %s immediately and allows correction', name => {
  const submit = vi.fn()
  render(<Form submit={submit} />)
  const field = screen.getByRole('textbox')
  fireEvent.change(field, { target: { value: name } })
  expect(screen.getByRole('alert').textContent).toContain('letters, digits, spaces and hyphens')
  fireEvent.click(screen.getByRole('button'))
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: 'Growth-Plus 2026' } })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button'))
  expect(submit).toHaveBeenCalledWith('Growth-Plus 2026')
})

test('supports multilingual names and keeps required and length constraints', () => {
  render(<Form submit={vi.fn()} />)
  const field = screen.getByRole('textbox')
  expect(field.validity.valueMissing).toBe(true)
  expect(field.maxLength).toBe(120)
  fireEvent.change(field, { target: { value: 'योजना 2' } })
  expect(field.checkValidity()).toBe(true)
})
