/**
 * Canteen Staff Module Navigation Configuration
 */

export const STAFF_NAV_CONFIG = [
  {
    group: 'Overview',
    items: [
      {
        id: 'staff-dashboard',
        label: 'Dashboard',
        path: '/canteen-staff-dashboard',
        icon: 'LayoutDashboard',
        badge: null,
        description: "Today's queue, live kitchen metrics & order status summary",
      },
    ],
  },
  {
    group: 'Operations',
    items: [
      {
        id: 'order-board',
        label: 'Pickup Orders',
        path: '/canteen-staff-dashboard/board',
        icon: 'ClipboardList',
        badge: 'Live',
        description: 'View authorized orders and pickup workflow',
      },
      {
        id: 'verify-pickup',
        label: 'Verify Pickup',
        path: '/canteen-staff-dashboard/verify',
        icon: 'CheckCircle2',
        badge: null,
        description: 'Verify collection and complete ready orders',
      },
    ],
  },
];

export const STAFF_APP_CONFIG = {
  institutionName: 'Canteen Staff Portal',
  portalName: 'Canteen Staff Portal'
};

export default STAFF_NAV_CONFIG;
