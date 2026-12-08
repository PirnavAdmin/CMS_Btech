import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', include: [
    'src/pages/portals/StudentLibrary.vitest.test.jsx',
    'src/features/faculty/FacultyLibrary.vitest.test.jsx',
  ] },
})
