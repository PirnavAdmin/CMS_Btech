import { Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from '../app/providers/AuthProvider'
import { ArrowLeft, Boxes, ClipboardList, LogOut, User, ChefHat } from 'lucide-react'
import { resolveEmployeeName } from '@/auth/identity.js'
import { CanteenProviders } from '../app/providers/CanteenProviders'
import { AssignedOutletGuard } from '../components/common/AssignedOutletGuard'
import { KitchenDisplayPage } from '../modules/canteen-staff/pages/KitchenDisplayPage'
import { StaffInventoryPage } from '../modules/canteen-staff/pages/StaffInventoryPage'
import { StaffStockRequestsPage } from '../modules/canteen-staff/pages/StaffStockRequestsPage'
import { StaffStockAlertsPage } from '../modules/canteen-staff/pages/StaffStockAlertsPage'
import { StaffStockRequestHistoryPage } from '../modules/canteen-staff/pages/StaffStockRequestHistoryPage'
import { StaffProfilePage } from '../modules/canteen-staff/pages/StaffProfilePage'

function ChefNavigationLayout() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const name = resolveEmployeeName(user, '')
  const links = [
    ['Kitchen Display', '/canteen-chef-dashboard', ChefHat],
    ['Inventory', '/canteen-chef-dashboard/inventory', Boxes],
    ['Requisitions', '/canteen-chef-dashboard/requisitions', ClipboardList],
    ['Low Stock', '/canteen-chef-dashboard/low-stock', Boxes],
    ['My Profile', '/canteen-chef-dashboard/profile', User],
  ]
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-page, #f8fafc)' }}>
      <nav aria-label="Chef navigation" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 16px', borderBottom: '1px solid var(--border-color, #dbe3ea)', background: 'var(--bg-surface, #fff)' }}>
        <strong style={{ marginRight: 8 }}>{name}</strong>
        {links.map(([label, path, Icon]) => (
          <NavLink key={path} to={path} end={path === '/canteen-chef-dashboard'} style={({ isActive }) => ({ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 10px', borderRadius: 8, textDecoration: 'none', color: isActive ? '#fff' : 'var(--text-primary, #334155)', background: isActive ? 'var(--color-primary, #526b7a)' : 'transparent', fontSize: 13, fontWeight: 600 })}>
            <Icon size={14} /> {label}
          </NavLink>
        ))}
        <button type="button" onClick={logout} style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, border: 0, background: 'transparent', color: 'var(--color-danger, #b91c1c)', padding: '7px 10px', cursor: 'pointer', fontWeight: 600 }}><LogOut size={14} /> Logout</button>
      </nav>
      <Outlet />
    </div>
  )
}

// Chef-only entry point. It reuses the existing kitchen screen and does not
// import the legacy staff HR shell (which belongs to the academic staff portal).
export default function ChefPortalRoutes() {
  return (
    <CanteenProviders notificationsEnabled={false}>
      <Routes>
        <Route element={<ChefNavigationLayout />}>
          <Route index element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><KitchenDisplayPage /></AssignedOutletGuard>} />
          <Route path="kitchen" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><KitchenDisplayPage /></AssignedOutletGuard>} />
          <Route path="inventory" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffInventoryPage /></AssignedOutletGuard>} />
          <Route path="stock-requests" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffStockRequestsPage /></AssignedOutletGuard>} />
          <Route path="requisitions" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffStockRequestsPage /></AssignedOutletGuard>} />
          <Route path="stock-requests/history" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffStockRequestHistoryPage /></AssignedOutletGuard>} />
          <Route path="alerts" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffStockAlertsPage /></AssignedOutletGuard>} />
          <Route path="low-stock" element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><StaffStockAlertsPage /></AssignedOutletGuard>} />
          <Route path="profile" element={<StaffProfilePage />} />
          <Route path="*" element={<Navigate to="/canteen-chef-dashboard" replace />} />
        </Route>
      </Routes>
    </CanteenProviders>
  )
}
