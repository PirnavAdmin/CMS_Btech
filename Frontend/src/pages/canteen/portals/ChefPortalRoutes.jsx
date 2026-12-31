import { Navigate, Route, Routes } from 'react-router-dom'
import { CanteenProviders } from '../app/providers/CanteenProviders'
import { AssignedOutletGuard } from '../components/common/AssignedOutletGuard'
import { KitchenDisplayPage } from '../modules/canteen-staff/pages/KitchenDisplayPage'

// Chef-only entry point. It reuses the existing kitchen screen and does not
// import the legacy staff HR shell (which belongs to the academic staff portal).
export default function ChefPortalRoutes() {
  return (
    <CanteenProviders notificationsEnabled={false}>
      <Routes>
        <Route
          index
          element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><KitchenDisplayPage /></AssignedOutletGuard>}
        />
        <Route
          path="kitchen"
          element={<AssignedOutletGuard dashboardPath="/canteen-chef-dashboard"><KitchenDisplayPage /></AssignedOutletGuard>}
        />
        <Route path="*" element={<Navigate to="/canteen-chef-dashboard" replace />} />
      </Routes>
    </CanteenProviders>
  )
}
