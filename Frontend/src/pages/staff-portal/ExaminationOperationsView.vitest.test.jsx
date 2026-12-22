// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ExaminationOperationsView from './ExaminationOperationsView.jsx'

afterEach(cleanup)

test('updates the page heading when navigating between reused examination routes', () => {
  const { rerender } = render(<ExaminationOperationsView screen="exam-subject-mapping" />)
  expect(screen.getByRole('heading', { level: 1, name: 'Subject & Course Mapping' })).toBeTruthy()

  rerender(<ExaminationOperationsView screen="exam-results" />)
  expect(screen.getByRole('heading', { level: 1, name: 'Results Management' })).toBeTruthy()
  expect(screen.getByText(/Official result records are not available/)).toBeTruthy()
})

test('filter controls remain usable without fabricating records', () => {
  render(<ExaminationOperationsView screen="exam-registration" />)
  fireEvent.change(screen.getByLabelText('Search Exam Registration & Eligibility'), { target: { value: 'sample' } })
  expect(screen.getByText('Filtered view — no local records have been simulated.')).toBeTruthy()
  expect(screen.getByText('No records available')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }))
  expect(screen.getByText('Live records and integration status')).toBeTruthy()
})
