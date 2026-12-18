import React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MyProfile from '../pages/profile/MyProfile'
import ProtectedRoute from '../components/ProtectedRoute'
import PortalRoute, { RoleDashboard } from '../components/portals/PortalRoute'
import { ROLES } from './roles'
import { signIn } from './auth'
import { authAccessApi, profileApi } from '../api/apiEndpoints'

vi.mock('../layouts/DashboardLayout', () => ({ default: ({ children }) => <>{children}</> }))
vi.mock('../api/apiEndpoints', async original => ({ ...await original(), authAccessApi: { get: vi.fn() }, profileApi: { getProfile: vi.fn(), updateProfile: vi.fn(), uploadPhoto: vi.fn() } }))
vi.mock('./collegeApi', async original => ({ ...await original(), getDepartments: vi.fn(async () => ({ data: [] })) }))
const profile = { id: 41, identifier: 'ADMIN-41', fullName: 'College Administrator', email: 'admin@example.edu', mobile: '9876543210', houseNumber: '12', address: 'Campus Road', pincode: '560001', city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', permanentHouseNumber: '12', permanentAddress: 'Campus Road', permanentPincode: '560001', permanentCity: 'Bengaluru', permanentDistrict: 'Bengaluru Urban', permanentState: 'Karnataka', dateOfBirth: '1990-01-01', collegeId: 7, collegeName: 'Test College', role: 'College Admin', profileCompleted: false }
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); authAccessApi.get.mockReset().mockResolvedValue(undefined); profileApi.getProfile.mockReset().mockResolvedValue({ ...profile }); profileApi.updateProfile.mockReset().mockResolvedValue({ ...profile, profileCompleted: true }) })
afterEach(cleanup)
const mount = (path = '/my-profile?profileSetup=1') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/my-profile" element={<MyProfile />} /><Route path="/dashboard" element={<h1>Dashboard reached</h1>} /><Route path="/login" element={<h1>Sign in</h1>} /></Routes></MemoryRouter>)

test.each(['/dashboard', '/faculty-portal/dashboard'])('a librarian with a legacy Faculty role reaches the librarian workspace from %s', async path => {
 signIn('FACULTY', 'access', 'refresh')
 sessionStorage.setItem('btech-user-designation', 'Librarian')
 render(<MemoryRouter initialEntries={[path]}><Routes>
   <Route path="/dashboard" element={<RoleDashboard />} />
   <Route element={<PortalRoute roles={[ROLES.FACULTY]} />}>
     <Route path="/faculty-portal/dashboard" element={<h1>Teaching dashboard</h1>} />
   </Route>
   <Route element={<PortalRoute roles={[ROLES.STAFF]} />}>
     <Route path="/staff-portal/dashboard" element={<h1>Librarian dashboard</h1>} />
   </Route>
 </Routes></MemoryRouter>)
 await screen.findByRole('heading', { name: 'Librarian dashboard' })
 expect(screen.queryByRole('heading', { name: 'Teaching dashboard' })).toBeNull()
})

test.each([
 ['NON_TEACHING_LIBRARIAN', {}],
 ['COLLEGE_7_LIBRARIAN', {}],
 ['LIBRARY_OPERATIONS', { designation: 'Librarian' }],
])('librarian with role %s can complete setup and reach the staff dashboard', async (role, identity) => {
 signIn(role, 'access', 'refresh', false, { ...identity, profileCompleted: false })
 const librarian = { ...profile, role: 'NON_TEACHING', designation: 'Librarian' }
 profileApi.getProfile.mockResolvedValueOnce(librarian).mockResolvedValue({ ...librarian, profileCompleted: true })
 profileApi.updateProfile.mockResolvedValue({ ...librarian, profileCompleted: true })
 render(<MemoryRouter initialEntries={['/my-profile?profileSetup=1']}><Routes>
   <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN, ROLES.STAFF]} />}>
     <Route path="/my-profile" element={<MyProfile />} />
   </Route>
   <Route path="/dashboard" element={<RoleDashboard />} />
   <Route path="/staff-portal/dashboard" element={<h1>Librarian dashboard</h1>} />
   <Route path="/unauthorized" element={<h1>Access restricted</h1>} />
 </Routes></MemoryRouter>)
 await screen.findByRole('heading', { name: 'Complete Your Profile' })
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
 await screen.findByRole('heading', { name: 'Librarian dashboard' })
})

test('profileSetup route renders the real profile screen and opens required setup without a hook crash', async () => {
 mount('/my-profile?profileSetup=1'); await screen.findByRole('heading', { name: 'My Profile' }); expect(await screen.findByRole('dialog')).toBeTruthy(); expect(screen.getByText(/Complete your profile setup to continue/)).toBeTruthy()
})
test('the close button dismisses required profile setup until it is reopened', async () => {
 profileApi.getProfile.mockResolvedValue({ ...profile, role: 'SUPER_ADMIN' })
 localStorage.setItem('btech-profile-completed', 'false')
 mount()
 await screen.findByRole('dialog', { name: 'Complete Your Profile' })
 fireEvent.click(screen.getByRole('button', { name: 'Close edit profile dialog' }))
 expect(screen.queryByRole('dialog')).toBeNull()
 expect(localStorage.getItem('btech-profile-completed')).toBe('false')
 expect(profileApi.updateProfile).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole('button', { name: 'Complete profile' }))
 expect(await screen.findByRole('dialog', { name: 'Complete Your Profile' })).toBeTruthy()
})
test('password setup does not open the profile form before the password stage completes', async () => {
 localStorage.setItem('btech-must-change-password', 'true'); mount('/my-profile?setup=1'); await screen.findByRole('heading', { name: 'My Profile' }); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.queryByText(/Complete your profile setup to continue/)).toBeNull()
})
test('ordinary completed profile remains viewable without opening the setup editor', async () => {
 profileApi.getProfile.mockResolvedValue({ ...profile, profileCompleted: true }); mount('/my-profile'); await screen.findByRole('heading', { name: 'My Profile' }); expect(screen.queryByRole('dialog')).toBeNull()
})
test('the profile card toggles its details while keeping the account overview visible', async () => {
 profileApi.getProfile.mockResolvedValue({ ...profile, profileCompleted: true })
 mount('/my-profile')
 const toggle = await screen.findByRole('button', { name: 'Hide details' })
 expect(screen.getByRole('heading', { name: 'Personal Information' })).toBeTruthy()
 fireEvent.click(toggle)
 expect(toggle.getAttribute('aria-expanded')).toBe('false')
 expect(screen.getByRole('heading', { name: profile.fullName })).toBeTruthy()
 expect(screen.queryByRole('heading', { name: 'Personal Information' })).toBeNull()
 fireEvent.click(screen.getByRole('button', { name: 'Show details' }))
 expect(toggle.getAttribute('aria-expanded')).toBe('true')
 expect(screen.getByRole('heading', { name: 'Personal Information' })).toBeTruthy()
})
test('profile update conflict explains duplicate email or mobile values', async () => {
 profileApi.getProfile.mockResolvedValue({ ...profile, profileCompleted: true })
 profileApi.updateProfile.mockRejectedValue(Object.assign(new Error('A record with the same unique value already exists.'), { status: 409 }))
 mount('/my-profile')
 await screen.findByRole('heading', { name: 'My Profile' })
 fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }))
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
 expect((await screen.findAllByText(/already linked to another account/i)).length).toBeGreaterThan(0)
})
test('Super Admin profile shows only core identity fields', async () => {
 profileApi.getProfile.mockResolvedValue({ ...profile, role: 'SUPER_ADMIN', profileCompleted: true })
 mount('/my-profile')
 await screen.findByRole('heading', { name: 'My Profile' })
 expect(screen.queryByText('Institutional Details')).toBeNull()
 expect(screen.queryByText('Address & Bio')).toBeNull()
 expect(screen.queryByText('Date of Birth')).toBeNull()
 expect(screen.queryByText('Department')).toBeNull()
 expect(screen.getByText('ID')).toBeTruthy()
 expect(screen.getByText('Role')).toBeTruthy()
})
test.each(['', 'College Admin'])('Super Admin profile shows the signed-in role when the profile role is %j', async profileRole => {
 signIn('super_admin', 'access', 'refresh')
 profileApi.getProfile.mockResolvedValue({ ...profile, role: profileRole, profileCompleted: true })
 mount('/my-profile')
 const role = await screen.findByText('Role', { selector: 'dt' })
 expect(role.nextElementSibling.textContent).toBe('Super Admin')
 fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }))
 expect(screen.getByText(/Role: Super Admin\./)).toBeTruthy()
})
test('staff profile displays the signed-in assigned role', async () => {
 signIn('staff', 'access', 'refresh', false, { assignedRole: 'Library Coordinator' })
 profileApi.getProfile.mockResolvedValue({ ...profile, role: 'Staff', profileCompleted: true })
 mount('/my-profile')
 const role = await screen.findByText('Assigned Role', { selector: 'dt' })
 expect(role.nextElementSibling.textContent).toBe('Library Coordinator')
})
test('college admin setup saves blank addresses and advances after server completion', async () => {
 localStorage.setItem('btech-authenticated', 'true')
 const { id, identifier, fullName, email, mobile, collegeId, collegeName, role } = profile
 const profileWithoutAddresses = { id, identifier, fullName, email, mobile, collegeId, collegeName, role, profileCompleted: false }
 profileApi.getProfile.mockResolvedValueOnce(profileWithoutAddresses).mockResolvedValueOnce({ ...profileWithoutAddresses, profileCompleted: true })
 mount()
 const dialog = await screen.findByRole('dialog')
 const addressFields = ['houseNumber', 'address', 'pincode', 'city', 'district', 'state',
   'permanentHouseNumber', 'permanentAddress', 'permanentPincode', 'permanentCity', 'permanentDistrict', 'permanentState']
 for (const field of addressFields) {
   const label = dialog.querySelector(`[name="${field}"]`).closest('label')
   expect(label.querySelector('.profile-required')).toBeNull()
 }
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })); await screen.findByRole('heading', { name: 'Dashboard reached' }); expect(profileApi.updateProfile).toHaveBeenCalledTimes(1); expect(profileApi.updateProfile.mock.calls[0][0]).toMatchObject({ fullName: profile.fullName, email: profile.email, houseNumber: '', address: '', pincode: '', permanentHouseNumber: '', permanentAddress: '', permanentPincode: '' }); expect(localStorage.getItem('btech-profile-completed')).toBe('true')
})
test('an incomplete server response does not bypass the profile setup gate', async () => {
 mount(); await screen.findByRole('dialog'); fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })); await waitFor(() => expect(profileApi.getProfile).toHaveBeenCalledTimes(2)); expect(screen.queryByRole('heading', { name: 'Dashboard reached' })).toBeNull(); expect(localStorage.getItem('btech-profile-completed')).not.toBe('true')
})

test('missing backend completion status keeps mandatory setup open after a successful save', async () => {
 localStorage.setItem('btech-profile-completed', 'false')
 const statusUnknown = { ...profile }; delete statusUnknown.profileCompleted
 profileApi.getProfile.mockReset().mockResolvedValueOnce(statusUnknown).mockResolvedValueOnce(statusUnknown)
 profileApi.updateProfile.mockResolvedValueOnce(statusUnknown)
 mount(); await screen.findByRole('dialog'); expect(screen.getByRole('heading', { name: 'Complete Your Profile' })).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })); await waitFor(() => expect(screen.getAllByText(/setup completion could not be confirmed/i).length).toBeGreaterThan(0)); expect(screen.getByRole('dialog')).toBeTruthy(); expect(screen.queryByRole('heading', { name: 'Dashboard reached' })).toBeNull(); expect(localStorage.getItem('btech-profile-completed')).toBe('false')
})

test('accepts confirmed completion from the save response when the profile readback omits the flag', async () => {
 localStorage.setItem('btech-authenticated', 'true')
 const { profileCompleted, ...readback } = profile
 profileApi.getProfile.mockResolvedValueOnce(profile).mockResolvedValueOnce(readback)
 mount()
 await screen.findByRole('dialog')
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
 await screen.findByRole('heading', { name: 'Dashboard reached' })
 expect(localStorage.getItem('btech-profile-completed')).toBe('true')
})

test('a Super Admin can finish setup when the server access record confirms completion', async () => {
 localStorage.setItem('btech-authenticated', 'true')
 const superAdmin = { ...profile, role: 'SUPER_ADMIN' }
 profileApi.getProfile.mockResolvedValue(superAdmin)
 profileApi.updateProfile.mockResolvedValueOnce(superAdmin)
 authAccessApi.get.mockResolvedValueOnce({ isSuperAdmin: true, profileCompleted: false })
   .mockResolvedValueOnce({ isSuperAdmin: true, profileCompleted: true })
 mount('/my-profile')
 await screen.findByRole('dialog')
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
 await screen.findByRole('heading', { name: 'Dashboard reached' })
 expect(localStorage.getItem('btech-profile-completed')).toBe('true')
})

test('mandatory setup keeps logout available', async () => {
 mount(); await screen.findByRole('dialog'); fireEvent.click(screen.getByRole('button', { name: 'Log out' })); expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
})

test('profile load never displays raw endpoint instructions', async () => {
 profileApi.getProfile.mockRejectedValue(new Error('Complete your profile using PATCH /api/v1/profile or PUT /api/v1/account/profile.'))
 mount(); await screen.findByRole('heading', { name: 'Profile unavailable' }); expect(screen.getByText('Unable to load profile information.')).toBeTruthy(); expect(screen.queryByText(/PATCH \/api\/v1\/profile/)).toBeNull()
})
