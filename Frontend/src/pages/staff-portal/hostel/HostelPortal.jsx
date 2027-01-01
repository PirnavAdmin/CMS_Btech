import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { createHostelSeed, loadHostelData, saveHostelData } from './hostelDemoStore.js'
import { HostelBlocksScreen, HostelDashboard, HostelRoomsScreen } from './HostelDashboardAndInfra.jsx'
import {
  HostelAllocationsScreen, HostelAttendanceScreen, HostelOutpassesScreen,
  HostelResidentsScreen, HostelVisitorsScreen,
} from './HostelResidentsOps.jsx'
import {
  HostelComplaintsScreen, HostelFeesScreen, HostelMessScreen,
  HostelNoticesScreen, HostelReportsScreen,
} from './HostelServicesAndReports.jsx'
import './hostel.css'

export default function HostelPortal({ screen = 'dashboard', identity = {} }) {
  const [data, setData] = useState(() => loadHostelData())
  const [toastState, setToastState] = useState(null)

  useEffect(() => {
    saveHostelData(data)
  }, [data])

  const toast = useCallback((message, tone = 'good') => {
    setToastState({ message, tone, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toastState) return undefined
    const timer = window.setTimeout(() => setToastState(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toastState])

  const updateData = useCallback(updater => {
    setData(prev => (typeof updater === 'function' ? updater(prev) : updater))
  }, [])

  const resetDemo = useCallback(() => {
    const fresh = createHostelSeed()
    setData(fresh)
    saveHostelData(fresh)
  }, [])

  const props = { data, updateData, toast, identity, onResetDemo: resetDemo }

  const renderScreen = () => {
    switch (screen) {
      case 'hostel-blocks': return <HostelBlocksScreen {...props} />
      case 'hostel-rooms': return <HostelRoomsScreen {...props} />
      case 'hostel-residents': return <HostelResidentsScreen {...props} />
      case 'hostel-allocations': return <HostelAllocationsScreen {...props} />
      case 'hostel-attendance': return <HostelAttendanceScreen {...props} />
      case 'hostel-outpasses': return <HostelOutpassesScreen {...props} />
      case 'hostel-visitors': return <HostelVisitorsScreen {...props} />
      case 'hostel-mess': return <HostelMessScreen {...props} />
      case 'hostel-complaints': return <HostelComplaintsScreen {...props} />
      case 'hostel-fees': return <HostelFeesScreen {...props} />
      case 'hostel-notices': return <HostelNoticesScreen {...props} />
      case 'hostel-reports': return <HostelReportsScreen {...props} />
      default: return <HostelDashboard {...props} />
    }
  }

  return (
    <>
      {renderScreen()}
      {toastState && (
        <div key={toastState.id} className={`hm-toast is-${toastState.tone}`} role="status" aria-live="polite">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{toastState.message}</span>
        </div>
      )}
    </>
  )
}
