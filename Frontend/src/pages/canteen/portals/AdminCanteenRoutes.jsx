import React, { lazy, Suspense, useMemo } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout.jsx';
import { getUserRole } from '../../../auth/auth.js';
import { isCanteenManagerRole } from '../utils/btechRoles';
import { CanteenProviders } from '../app/providers/CanteenProviders';
import { CanteenNavbarOutletPill, CanteenCompactOutletSummary, CanteenCompactOutletSection } from '../components/common/CanteenNavbarOutletPill';
import StaffAssignmentsInfo from '../components/common/StaffAssignmentsInfo';
import './AdminCanteenRoutes.css';

const DashboardPage = lazy(() => import('../modules/admin/dashboard/pages/DashboardPage'));
const MenuListPage = lazy(() => import('../modules/admin/menu/pages/MenuListPage'));
const OrderListPage = lazy(() => import('../modules/admin/orders/pages/OrderListPage'));
const InventoryPage = lazy(() => import('../modules/admin/inventory/pages/InventoryPage'));
const ReportsPage = lazy(() => import('../modules/admin/reports/pages/ReportsPage'));
const FeedbackPage = lazy(() => import('../modules/admin/feedback/pages/FeedbackPage'));
const CanteenListPage = lazy(() => import('../modules/admin/outlets/pages/CanteenListPage'));
const AddCanteenPage = lazy(() => import('../modules/admin/outlets/pages/AddCanteenPage'));
const EditCanteenPage = lazy(() => import('../modules/admin/outlets/pages/EditCanteenPage'));
const CanteenDetailsPage = lazy(() => import('../modules/admin/outlets/pages/CanteenDetailsPage'));
const CategoryListPage = lazy(() => import('../modules/admin/categories/pages/CategoryListPage'));
const AddCategoryPage = lazy(() => import('../modules/admin/categories/pages/AddCategoryPage'));
const EditCategoryPage = lazy(() => import('../modules/admin/categories/pages/EditCategoryPage'));
const CategoryDetailsPage = lazy(() => import('../modules/admin/categories/pages/CategoryDetailsPage'));
const SettingsPage = lazy(() => import('../modules/admin/settings/pages/SettingsPage'));
const WalletManagementPage = lazy(() => import('../modules/admin/wallets/pages/WalletManagementPage'));


const buildRouteHeaders = (basePath) => [
  { prefix: `${basePath}/my-attendance`, title: 'My Attendance', subtitle: 'Daily check-in, check-out, attendance history and regularization' },
  { prefix: `${basePath}/leave`, title: 'Staff Leave', subtitle: 'Apply for leave, check balances and track approvals' },
  { prefix: `${basePath}/reimbursements`, title: 'Reimbursements', subtitle: 'Submit expense claims and track reimbursement payouts' },
  { prefix: `${basePath}/holidays`, title: 'Holidays', subtitle: 'View published academic and institutional holidays' },
  { prefix: `${basePath}/academic-calendar`, title: 'Academic Calendar', subtitle: 'View published campus events, staff schedules, and holidays' },
  { prefix: `${basePath}/profile`, title: 'My Profile', subtitle: 'View and manage your staff profile and documents' },
];

const buildManagementTabs = (basePath) => [
  { to: basePath, label: 'Dashboard', end: true },
  { to: `${basePath}/menu`, label: 'Menu Management' },
  { to: `${basePath}/orders`, label: 'Order Management' },
  { to: `${basePath}/inventory`, label: 'Inventory Management' },
  { to: `${basePath}/outlets`, label: 'Outlet Management' },
  { to: `${basePath}/categories`, label: 'Category Management' },
  { to: `${basePath}/reports`, label: 'Reports' },
  { to: `${basePath}/feedback`, label: 'Feedback' },
  { to: `${basePath}/wallets`, label: 'Wallets' },
  { to: `${basePath}/settings`, label: 'Settings' },
];

export default function AdminCanteenRoutes({ managerPortal = false }) {
  const { pathname } = useLocation();
  const userRole = getUserRole();
  const isCanteenManager = isCanteenManagerRole(userRole, { role: userRole });
  const isManagerRoute = managerPortal || pathname.startsWith('/canteen-manager') || isCanteenManager;
  const basePath = isManagerRoute ? '/canteen-manager' : '/admin-dashboard/canteen';

  const routeHeaders = useMemo(() => buildRouteHeaders(basePath), [basePath]);
  const managementTabs = useMemo(() => buildManagementTabs(basePath), [basePath]);

  const headerMeta = routeHeaders.find((item) => pathname.startsWith(item.prefix)) || {
    title: 'Canteen Management',
    subtitle: 'Outlets, Menus, Orders, Inventory & Reports',
  };

  return (
    <CanteenProviders embedded>
      <DashboardLayout
        title={headerMeta.title}
        subtitle={headerMeta.subtitle}
        breadcrumb={[{ label: 'Campus Canteen' }, { label: headerMeta.title }]}
        profilePath={isManagerRoute ? '/canteen-manager/profile' : '/admin-dashboard/settings/my-profile'}
        showBoardSelector={!isManagerRoute}
        extraSelectorsSlot={isManagerRoute ? <CanteenNavbarOutletPill allowSwitch /> : null}
        compactExtraSummary={isManagerRoute ? <CanteenCompactOutletSummary allowSwitch /> : null}
        compactExtraSlot={isManagerRoute ? (closeModal) => <CanteenCompactOutletSection allowSwitch onClose={closeModal} /> : null}
        actions={!isManagerRoute ? <CanteenNavbarOutletPill allowSwitch alignRight /> : null}
        hidePageHeader={isManagerRoute}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          {!isManagerRoute && (
            <nav className="canteen-admin-tabs" aria-label="Canteen Management navigation">
              {managementTabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={Boolean(tab.end)}
                  className={({ isActive }) =>
                    `canteen-admin-tab${isActive ? ' is-active' : ''}`
                  }
                >
                  {tab.label}
                </NavLink>
              ))}
            </nav>
          )}
          <Suspense fallback={<div style={{ padding: '24px' }}>Loading Canteen module...</div>}>
            <Routes>
              <Route index element={<DashboardPage />} />
              <Route path="dashboard" element={<Navigate to={basePath} replace />} />
              <Route path="menu" element={<MenuListPage />} />
              <Route path="orders" element={<OrderListPage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="feedback" element={<FeedbackPage />} />
              <Route path="outlets" element={<CanteenListPage />} />
              <Route path="outlets/create" element={<AddCanteenPage />} />
              <Route path="outlets/:id" element={<CanteenDetailsPage />} />
              <Route path="outlets/:id/edit" element={<EditCanteenPage />} />
              <Route path="assign-staff" element={<StaffAssignmentsInfo />} />
              <Route path="assign-staff/add" element={<StaffAssignmentsInfo />} />
              <Route path="assign-staff/:id/edit" element={<StaffAssignmentsInfo />} />
              <Route path="assign-staff/:id" element={<StaffAssignmentsInfo />} />
              <Route path="categories" element={<CategoryListPage />} />
              <Route path="categories/create" element={<AddCategoryPage />} />
              <Route path="categories/:id" element={<CategoryDetailsPage />} />
              <Route path="categories/:id/edit" element={<EditCategoryPage />} />
              <Route path="wallets" element={<WalletManagementPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to={basePath} replace />} />
            </Routes>
          </Suspense>
        </div>
      </DashboardLayout>
    </CanteenProviders>
  );
}
