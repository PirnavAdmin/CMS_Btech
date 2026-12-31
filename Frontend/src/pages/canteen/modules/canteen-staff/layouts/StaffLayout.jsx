import React from 'react';
import { Outlet } from 'react-router-dom';
import { Boxes } from 'lucide-react';
import DashboardLayout from '../../../../../layouts/DashboardLayout.jsx';
import { STAFF_NAV_CONFIG } from '../constants/staffNavigation';
import StaffOrderNotificationCard from '../components/StaffOrderNotificationCard';
import { CanteenNavbarOutletPill } from '../../../components/common/CanteenNavbarOutletPill';

const STAFF_ICON_MAP = {
  LayoutDashboard: Boxes,
  ClipboardList: Boxes,
  Flame: Boxes,
  UtensilsCrossed: Boxes,
  Boxes,
  AlertTriangle: Boxes,
  CalendarCheck: Boxes,
  CalendarOff: Boxes,
  ReceiptIndianRupee: Boxes,
  CalendarDays: Boxes,
  User: Boxes,
  Settings: Boxes,
};

const STAFF_MENU = STAFF_NAV_CONFIG.map((group) => ({
  section: group.group,
  items: group.items.map((item) => ({
    to: item.path,
    label: item.label,
    icon: STAFF_ICON_MAP[item.icon] || Boxes,
  })),
}));

export const StaffLayout = () => {
  return (
    <DashboardLayout
      title="Canteen Staff Dashboard"
      subtitle="Orders, kitchen operations, and inventory"
      breadcrumb={[{ label: 'Campus Canteen' }, { label: 'Dashboard' }]}
      menuOverride={STAFF_MENU}
      profilePath="/canteen-staff-dashboard/profile"
      settingsPath="/canteen-staff-dashboard/settings"
      showBoardSelector={false}
      extraSelectorsSlot={<CanteenNavbarOutletPill allowSwitch />}
      hidePageHeader
    >
      <div className="canteen-staff-cms-content">
        <StaffOrderNotificationCard />
        <Outlet />
      </div>
    </DashboardLayout>
  );
};

export default StaffLayout;
