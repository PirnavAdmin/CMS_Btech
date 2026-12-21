import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { getCollegeById } from '../../auth/collegeApi.js'
import AccountsBilling from './AccountsBilling.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ access: { isSuperAdmin: true }, canView: () => true }),
}))
vi.mock('../../auth/collegeApi.js', () => ({
  getColleges: async () => [
    { collegeId: 1, collegeName: 'City College', collegeCode: 'CC', email: 'office@city.example' },
    { collegeId: 2, collegeName: 'Hill College', collegeCode: 'HC' },
  ],
  getCollegeById: vi.fn(),
  getCollegeLogoUrl: () => '',
  unwrapCollegeRecord: row => row,
}))
vi.mock('../../api/apiEndpoints.js', () => ({
  subscriptionsApi: { list: async () => [{ subscriptionId: 12, organizationId: 2, planName: 'Growth', price: 500, maximumUsers: 25, status: 'Active' }] },
  userDirectoryApi: { getAll: async () => [] },
}))

afterEach(cleanup)

async function openDirectory() {
  render(<MemoryRouter><AccountsBilling /></MemoryRouter>)
  fireEvent.click(screen.getByRole('tab', { name: 'College Accounts' }))
  await screen.findByRole('button', { name: 'View details for Hill College' })
}

test('a delayed response cannot replace the selected college in the popup', async () => {
  let finish
  getCollegeById.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce({ data: { collegeId: 2, city: 'Hyderabad', contactNumber: '1234567890' } })
  await openDirectory()
  fireEvent.click(screen.getByRole('button', { name: 'View details for City College' }))
  fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
  fireEvent.click(screen.getByRole('button', { name: 'View details for Hill College' }))
  const dialog = screen.getByRole('dialog', { name: 'College details' })
  expect(dialog.parentElement).toBe(document.body)
  const popup = within(dialog)
  const history = popup.getByText(/Subscription history/).closest('details')
  expect(history.open).toBe(false)
  fireEvent.click(history.querySelector('summary'))
  expect(history.open).toBe(true)
  await popup.findByText('Hyderabad')
  expect(String(getCollegeById.mock.lastCall[0])).toBe('2')
  await act(async () => finish({ data: { collegeId: 1, city: 'Chennai' } }))
  expect(popup.getByText('Hill College')).toBeTruthy()
  expect(popup.getByText('1234567890')).toBeTruthy()
  expect(popup.getAllByText('Growth').length).toBeGreaterThan(0)
  expect(popup.queryByText('Chennai')).toBeNull()
  fireEvent.click(popup.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('directory data remains visible when the profile cannot load', async () => {
  getCollegeById.mockRejectedValueOnce(new Error('Offline'))
  await openDirectory()
  fireEvent.click(screen.getByRole('button', { name: 'View details for City College' }))
  const popup = within(screen.getByRole('dialog'))
  await popup.findByText(/Full profile unavailable/)
  expect(popup.getByText('office@city.example')).toBeTruthy()
  expect(popup.getByText(/No subscription is linked/)).toBeTruthy()
})
