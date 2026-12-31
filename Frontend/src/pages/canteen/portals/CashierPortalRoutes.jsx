import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import CashierLayout from '../modules/cashier/layouts/CashierLayout.jsx';
import { CanteenProviders } from '../app/providers/CanteenProviders';
import { CanteenProvider } from '../app/providers/CanteenProvider';
import { AssignedOutletGuard } from '../components/common/AssignedOutletGuard';
import { CanteenNavbarOutletPill, CanteenCompactOutletSummary, CanteenCompactOutletSection } from '../components/common/CanteenNavbarOutletPill';
import CashierDashboardPage from '../modules/cashier/pages/CashierDashboardPage';
import CashierReportsPage from '../modules/cashier/pages/CashierReportsPage';
import StaffProfilePage from '../modules/canteen-staff/pages/StaffProfilePage';
import StaffAttendancePage from '../modules/canteen-staff/pages/StaffAttendancePage';
import StaffLeavePage from '../modules/canteen-staff/pages/StaffLeavePage';
import StaffReimbursementPage from '../modules/canteen-staff/pages/StaffReimbursementPage';
import StaffHolidaysPage from '../modules/canteen-staff/pages/StaffHolidaysPage';
import '../modules/cashier/styles/cashier.css';

const OrderListPage = lazy(() => import('../modules/admin/orders/pages/OrderListPage'));
const WalletManagementPage = lazy(() => import('../modules/admin/wallets/pages/WalletManagementPage'));

const ROUTE_HEADERS = [
  { prefix: '/cashier-dashboard/orders', title: 'Order Management', subtitle: 'Manage counter orders, billing, and kitchen fulfillment' },
  { prefix: '/cashier-dashboard/wallets', title: 'Campus Wallets', subtitle: 'Verify student & staff top-ups and inspect campus wallet balances' },
  { prefix: '/cashier-dashboard/reports', title: 'Reports', subtitle: 'View daily cashier sales and transaction reports' },
  { prefix: '/cashier-dashboard/my-attendance', title: 'My Attendance', subtitle: 'Daily check-in, check-out, attendance history and regularization' },
  { prefix: '/cashier-dashboard/leave', title: 'Staff Leave', subtitle: 'Apply for leave, check balances and track approvals' },
  { prefix: '/cashier-dashboard/reimbursements', title: 'Reimbursements', subtitle: 'Submit expense claims and track reimbursement payouts' },
  { prefix: '/cashier-dashboard/holidays', title: 'Holidays', subtitle: 'View published academic and institutional holidays' },
  { prefix: '/cashier-dashboard/academic-calendar', title: 'Academic Calendar', subtitle: 'View published campus events, staff schedules, and holidays' },
  { prefix: '/cashier-dashboard/profile', title: 'My Profile', subtitle: 'View and manage your staff profile and documents' },
  { prefix: '/cashier-dashboard/settings', title: 'Settings', subtitle: 'Manage your account, profile settings, and password.' },
];

export default function CashierPortalRoutes() {
  const { pathname } = useLocation();
  const headerMeta = ROUTE_HEADERS.find((item) => pathname.startsWith(item.prefix)) || {
    title: 'Cashier Dashboard',
    subtitle: 'Live counter billing, payment reconciliation, and kitchen queue overview.',
  };

  return (
    <CanteenProviders embedded cashierMode>
      <CashierLayout>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%', paddingBottom: '24px' }}>
          <Suspense fallback={<div style={{ padding: '24px' }}>Loading Cashier POS...</div>}>
            <Routes>
              <Route
                index
                element={
                  <div className="cashier-shell cashier-embedded-shell">
                    <CashierDashboardPage />
                  </div>
                }
              />
              <Route path="dashboard" element={<Navigate to="/cashier-dashboard" replace />} />
              <Route path="pos" element={<Navigate to="/cashier-dashboard" replace />} />
              <Route
                path="orders"
                element={
                  <AssignedOutletGuard dashboardPath="/cashier-dashboard">
                    <CanteenProvider>
                      <div className="cashier-shell cashier-embedded-shell">
                        <OrderListPage cashierMode />
                      </div>
                    </CanteenProvider>
                  </AssignedOutletGuard>
                }
              />
              <Route
                path="wallets"
                element={
                  <AssignedOutletGuard dashboardPath="/cashier-dashboard">
                    <div className="cashier-shell cashier-embedded-shell">
                      <WalletManagementPage cashierMode />
                    </div>
                  </AssignedOutletGuard>
                }
              />
              <Route
                path="reports"
                element={
                  <AssignedOutletGuard dashboardPath="/cashier-dashboard">
                    <div className="cashier-shell cashier-embedded-shell">
                      <CashierReportsPage />
                    </div>
                  </AssignedOutletGuard>
                }
              />
              <Route path="profile" element={<StaffProfilePage />} />
              <Route path="my-profile" element={<StaffProfilePage />} />
              <Route path="my-attendance" element={<StaffAttendancePage />} />
              <Route path="leave" element={<StaffLeavePage />} />
              <Route path="staff-leave" element={<StaffLeavePage />} />
              <Route path="reimbursements" element={<StaffReimbursementPage />} />
              <Route path="holidays" element={<StaffHolidaysPage />} />
              <Route path="*" element={<Navigate to="/cashier-dashboard" replace />} />
            </Routes>
          </Suspense>
        </div>
      </CashierLayout>
    </CanteenProviders>
  );
}
