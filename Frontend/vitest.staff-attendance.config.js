import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/pages/staff-portal/StaffAttendance.vitest.test.jsx', 'src/pages/staff-portal/staffPortalConfig.vitest.test.jsx', 'src/pages/staff-portal/StaffLeaveRoster.vitest.test.jsx', 'src/pages/staff-portal/LabAssistantOperations.vitest.test.jsx'],
  },
})
