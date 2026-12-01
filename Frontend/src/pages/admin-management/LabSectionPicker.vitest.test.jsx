import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import LabSectionPicker from './LabSectionPicker'

afterEach(cleanup)

test('lab filters cascade from section records and retain selections across courses', () => {
  const engineering = { courseId: 1, courseName: 'Engineering' }
  const candidates = [
    { ...engineering, sectionId: 1, sectionName: 'Section A', departmentId: 11, departmentName: 'Computing', branchId: 21, branchName: 'Software' },
    { ...engineering, sectionId: 2, sectionName: 'Section B', departmentId: 12, departmentName: 'Civil', branchId: 22, branchName: 'Structures' },
    { ...engineering, sectionId: 3, sectionName: 'Section C', departmentId: 13, departmentName: 'Administration', departmentType: 'NON_COURSE' },
    { courseId: 2, courseName: 'Diploma', sectionId: 4, sectionName: 'Section D', departmentId: 14, departmentName: 'Production' },
  ]
  function Picker() {
    const [selected, setSelected] = useState(['4'])
    return <LabSectionPicker candidates={candidates} selectedIds={selected} setSelectedIds={setSelected} />
  }

  render(<Picker />)
  const course = screen.getByLabelText('Course')
  const department = screen.getByLabelText('Department')
  const branch = screen.getByLabelText('Branch')
  expect(department.disabled).toBe(true)

  fireEvent.change(course, { target: { value: '1' } })
  expect(screen.getByRole('option', { name: 'Computing' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Production' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'Administration' })).toBeNull()
  fireEvent.change(department, { target: { value: '11' } })
  expect(screen.getByRole('option', { name: 'Software' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Structures' })).toBeNull()
  fireEvent.change(branch, { target: { value: '21' } })
  fireEvent.click(screen.getByRole('checkbox', { name: /Section A/ }))

  fireEvent.change(course, { target: { value: '2' } })
  expect(department.value).toBe('')
  expect(branch.value).toBe('')
  expect(screen.getByRole('checkbox', { name: 'Section D' }).checked).toBe(true)
  expect(screen.getByText(/2 selected/)).toBeTruthy()
})
