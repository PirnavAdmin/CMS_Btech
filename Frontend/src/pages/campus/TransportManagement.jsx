import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  FiBarChart2,
  FiCalendar,
  FiCheckCircle,
  FiCreditCard,
  FiDownload,
  FiEdit2,
  FiMapPin,
  FiNavigation,
  FiPlus,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiTool,
  FiTrash2,
  FiTruck,
  FiUserCheck,
  FiUsers,
} from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import { useAcademic } from '../../context/AcademicContext'
import { transportApi } from '../../api/apiEndpoints'
import { openStreetMapEmbedUrl, subscribeTransportHub } from '../../utils/transportRealtime'
import './TransportManagement.css'

const TABS = [
  { id: 'overview', label: 'Overview', icon: FiNavigation },
  { id: 'routes', label: 'Routes & Stops', icon: FiMapPin },
  { id: 'vehicles', label: 'Vehicles', icon: FiTruck },
  { id: 'staff', label: 'Drivers & Attendants', icon: FiUserCheck },
  { id: 'assignments', label: 'Vehicle Assignments', icon: FiCheckCircle },
  { id: 'students', label: 'Student Pass & Fees', icon: FiUsers },
  { id: 'trips', label: 'Daily Trips & Attendance', icon: FiCalendar },
  { id: 'maintenance', label: 'Maintenance Logs', icon: FiTool },
  { id: 'reports', label: 'Reports & Fleet Alerts', icon: FiBarChart2 },
]

const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const dateInput = value => (value ? String(value).slice(0, 10) : '')
const displayDate = value => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
const complianceBadge = (value, label) => {
  if (!value) return <span className="tm-badge muted">{label}: —</span>
  const days = Math.ceil((new Date(value) - new Date()) / 86400000)
  if (days < 0) return <span className="tm-badge warn">{label}: Expired</span>
  if (days <= 30) return <span className="tm-badge warn">{label}: {days}d left</span>
  return <span className="tm-badge">{label}: {displayDate(value)}</span>
}
const computeDistanceFare = (distanceKm, minRangeKm = 5, baseFare = 1000, ratePerKm = 100) => {
  const d = Number(distanceKm)
  if (!Number.isFinite(d) || d <= 0) return Math.round(Number(baseFare || 0))
  const extraKm = Math.max(0, d - Number(minRangeKm || 0))
  return Math.round(Number(baseFare || 0) + extraKm * Number(ratePerKm || 0))
}
const downloadCsv = (filename, headers, rows) => {
  const escape = val => `"${String(val ?? '').replaceAll('"', '""')}"`
  const csv = [headers.map(escape).join(','), ...rows.map(row => row.map(escape).join(','))].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export default function TransportManagement({ embedded = false, forcedTab = null } = {}) {
  const { selectedCollegeId, selectedAcademicYearId } = useAcademic()
  const [params, setParams] = useSearchParams()
  const activeTab = forcedTab && TABS.some(t => t.id === forcedTab)
    ? forcedTab
    : (TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'overview')

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [feeStatusFilter, setFeeStatusFilter] = useState('All')
  const [routeFilter, setRouteFilter] = useState('')

  const [dashboard, setDashboard] = useState(null)
  const [routes, setRoutes] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [pickupPoints, setPickupPoints] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [drivers, setDrivers] = useState([])
  const [attendants, setAttendants] = useState([])
  const [staffCandidates, setStaffCandidates] = useState([])
  const [vehicleAssignments, setVehicleAssignments] = useState([])
  const [studentCandidates, setStudentCandidates] = useState([])
  const [studentAssignments, setStudentAssignments] = useState([])
  const [fees, setFees] = useState([])
  const [trips, setTrips] = useState([])
  const [selectedTripId, setSelectedTripId] = useState(null)
  const [tripAttendance, setTripAttendance] = useState([])
  const [maintenances, setMaintenances] = useState([])
  const [liveGps, setLiveGps] = useState([])
  const [notifications, setNotifications] = useState([])
  const [selectedGpsVehicleId, setSelectedGpsVehicleId] = useState(null)

  // Modals
  const [modalError, setModalError] = useState('')
  const [routeModal, setRouteModal] = useState(null)
  const [stopModal, setStopModal] = useState(null)
  const [vehicleModal, setVehicleModal] = useState(null)
  const [syncModal, setSyncModal] = useState(null) // { role: 'driver' | 'attendant', staffId, licenseNo, licenseExpiry }
  const [driverModal, setDriverModal] = useState(null)
  const [vehAssignModal, setVehAssignModal] = useState(null)
  const [stuAssignModal, setStuAssignModal] = useState(null)
  const [feeModal, setFeeModal] = useState(null)
  const [tripModal, setTripModal] = useState(null)
  const [maintenanceModal, setMaintenanceModal] = useState(null)
  const [generateFeesModal, setGenerateFeesModal] = useState(null)
  const [busPassModal, setBusPassModal] = useState(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [
        dash,
        routeRows,
        vehicleRows,
        driverRows,
        attendantRows,
        vehAssignRows,
        stuAssignRows,
        feeRows,
        staffRows,
        studentRows,
        tripRows,
        maintRows,
        gpsRows,
        notifRows,
      ] = await Promise.all([
        transportApi.getDashboard(selectedCollegeId),
        transportApi.getRoutes(selectedCollegeId),
        transportApi.getVehicles(selectedCollegeId),
        transportApi.getDrivers(selectedCollegeId),
        transportApi.getAttendants(selectedCollegeId),
        transportApi.getVehicleAssignments(selectedCollegeId),
        transportApi.getStudentAssignments(selectedCollegeId),
        transportApi.getFees(selectedCollegeId),
        transportApi.getStaffCandidates(selectedCollegeId),
        transportApi.getStudentCandidates(selectedCollegeId),
        transportApi.getTrips(selectedCollegeId),
        transportApi.getMaintenances(selectedCollegeId),
        transportApi.getLiveGps(selectedCollegeId).catch(() => []),
        transportApi.getNotifications(selectedCollegeId).catch(() => []),
      ])
      setDashboard(dash)
      setRoutes(routeRows)
      setVehicles(vehicleRows)
      setDrivers(driverRows)
      setAttendants(attendantRows)
      setVehicleAssignments(vehAssignRows)
      setStudentAssignments(stuAssignRows)
      setFees(feeRows)
      setStaffCandidates(staffRows)
      setStudentCandidates(studentRows)
      setTrips(tripRows)
      setMaintenances(maintRows)
      setLiveGps(gpsRows)
      setNotifications(notifRows)
      if (gpsRows.length > 0) {
        setSelectedGpsVehicleId(prev => (gpsRows.some(g => g.vehicleId === prev) ? prev : gpsRows[0].vehicleId))
      }
      if (tripRows.length > 0) {
        setSelectedTripId(prev => (tripRows.some(t => t.tripId === prev) ? prev : tripRows[0].tripId))
      } else {
        setSelectedTripId(null)
      }
      if (routeRows.length > 0) {
        setSelectedRouteId(prev => (routeRows.some(r => r.routeId === prev) ? prev : routeRows[0].routeId))
      } else {
        setSelectedRouteId(null)
      }
    } catch (err) {
      setError(err?.message || 'Unable to load transport data.')
    } finally {
      setLoading(false)
    }
  }, [selectedCollegeId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    return subscribeTransportHub({
      collegeId: selectedCollegeId,
      onLocation: ping => {
        setLiveGps(prev => [ping, ...prev.filter(g => g.vehicleId !== ping.vehicleId)])
        setSelectedGpsVehicleId(prev => prev || ping.vehicleId)
      },
      onNotification: notif => {
        setNotifications(prev => [notif, ...prev].slice(0, 30))
      },
    })
  }, [selectedCollegeId])

  const loadStops = useCallback(async (routeId) => {
    if (!routeId) { setPickupPoints([]); return }
    try {
      const rows = await transportApi.getPickupPoints(routeId, selectedCollegeId)
      setPickupPoints(rows)
    } catch (err) {
      setError(err?.message || 'Unable to load pickup points.')
    }
  }, [selectedCollegeId])

  useEffect(() => {
    loadStops(selectedRouteId)
  }, [selectedRouteId, loadStops])

  const loadTripAttendance = useCallback(async (tripId) => {
    if (!tripId) { setTripAttendance([]); return }
    try {
      const rows = await transportApi.getTripAttendance(tripId, selectedCollegeId)
      setTripAttendance(rows)
    } catch (err) {
      setError(err?.message || 'Unable to load trip attendance.')
    }
  }, [selectedCollegeId])

  useEffect(() => {
    loadTripAttendance(selectedTripId)
  }, [selectedTripId, loadTripAttendance])

  const setTab = id => {
    setParams({ tab: id })
    setSearch('')
    setError('')
    setNotice('')
  }

  const runAction = async (fn, successMsg) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice(successMsg)
      await loadAll()
      if (selectedRouteId) await loadStops(selectedRouteId)
      return true
    } catch (err) {
      setError(err?.message || 'Operation failed.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const q = search.trim().toLowerCase()
  const filteredRoutes = useMemo(
    () => routes.filter(r => !q || `${r.routeNumber} ${r.routeName} ${r.startLocation} ${r.endLocation}`.toLowerCase().includes(q)),
    [routes, q]
  )
  const filteredVehicles = useMemo(
    () => vehicles.filter(v => !q || `${v.vehicleNumber} ${v.vehicleName || ''} ${v.vehicleType}`.toLowerCase().includes(q)),
    [vehicles, q]
  )
  const filteredDrivers = useMemo(
    () => drivers.filter(d => !q || `${d.driverName} ${d.employeeId || ''} ${d.licenseNo || ''} ${d.mobileNo || ''}`.toLowerCase().includes(q)),
    [drivers, q]
  )
  const filteredAttendants = useMemo(
    () => attendants.filter(a => !q || `${a.attendantName} ${a.employeeId || ''} ${a.mobileNo || ''}`.toLowerCase().includes(q)),
    [attendants, q]
  )
  const filteredStudentAssignments = useMemo(
    () => studentAssignments.filter(
      s => (!routeFilter || String(s.routeId) === String(routeFilter))
        && (!q || `${s.studentName} ${s.admissionNumber || ''} ${s.rollNumber || ''} ${s.routeNumber || ''} ${s.routeName || ''} ${s.stopName || ''}`.toLowerCase().includes(q))
    ),
    [studentAssignments, q, routeFilter]
  )
  const filteredFees = useMemo(
    () => fees.filter(f => (feeStatusFilter === 'All' || f.status === feeStatusFilter) && (!q || `${f.studentName} ${f.admissionNumber || ''} ${f.feePeriod} ${f.status}`.toLowerCase().includes(q))),
    [fees, q, feeStatusFilter]
  )

  const content = (
    <>
    <div className="tm-shell">
      {!embedded && (
        <PageHeader
          title="Transport Management"
          subtitle="Manage campus bus routes, pickup points, vehicles, staff-synced drivers & attendants, student allocations, and transport fees."
          actions={
            <button type="button" className="tm-btn" onClick={loadAll} disabled={loading}>
              <FiRefreshCw /> {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          }
        />
      )}

      {embedded && (
        <div className="tm-toolbar" style={{ justifyContent: 'flex-end', marginBottom: '-0.25rem' }}>
          <button type="button" className="tm-btn" onClick={loadAll} disabled={loading}>
            <FiRefreshCw /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      )}

      {error && <div className="tm-banner error">{error}</div>}
      {notice && <div className="tm-banner success">{notice}</div>}

      {!forcedTab && (
        <div className="tm-tabs" role="tablist">
          {TABS.map(tab => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`tm-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setTab(tab.id)}
              >
                <Icon /> {tab.label}
              </button>
            )
          })}
        </div>
      )}

        {activeTab === 'overview' && (
          <>
            <div className="tm-kpi-grid">
              <div className="tm-kpi-card"><span className="tm-kpi-label">Active Routes</span><span className="tm-kpi-value">{dashboard?.activeRoutes ?? 0}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Active Vehicles</span><span className="tm-kpi-value">{dashboard?.activeVehicles ?? 0}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Drivers / Attendants</span><span className="tm-kpi-value">{dashboard?.activeDrivers ?? 0} / {dashboard?.activeAttendants ?? 0}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Assigned Students</span><span className="tm-kpi-value">{dashboard?.assignedStudents ?? 0}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Collected Fee</span><span className="tm-kpi-value">{money(dashboard?.paidFeeAmount)}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Pending Fee</span><span className="tm-kpi-value">{money(dashboard?.pendingFeeAmount)}</span></div>
            </div>

            <div className="tm-card">
              <div className="tm-toolbar">
                <h3 style={{ margin: 0 }}>Active Vehicle-Route Deployments</h3>
                <button type="button" className="tm-btn primary" onClick={() => setTab('assignments')}>
                  Manage Deployments
                </button>
              </div>
              {vehicleAssignments.length === 0 ? (
                <EmptyState title="No vehicle assignments yet" description="Assign a vehicle, route, and driver to start allocating students." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Vehicle</th>
                        <th>Route</th>
                        <th>Driver</th>
                        <th>Attendant</th>
                        <th>Occupancy</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehicleAssignments.map(a => (
                        <tr key={a.assignmentId}>
                          <td><strong>{a.vehicleNumber}</strong> {a.vehicleName ? `· ${a.vehicleName}` : ''}</td>
                          <td>{a.routeNumber} — {a.routeName}</td>
                          <td>{a.driverName} {a.driverMobile ? `(${a.driverMobile})` : ''}</td>
                          <td>{a.attendantName || '—'}</td>
                          <td>{a.occupiedSeats} / {a.capacity}</td>
                          <td><span className={`tm-badge ${a.isActive ? '' : 'muted'}`}>{a.isActive ? 'Active' : 'Inactive'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'routes' && (
          <div className="tm-split">
            <div className="tm-card">
              <div className="tm-toolbar">
                <div className="tm-search">
                  <FiSearch />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search routes..." />
                </div>
                <button
                  type="button"
                  className="tm-btn primary"
                  onClick={() => setRouteModal({
                    routeNumber: '', routeCode: '', routeName: '', startLocation: '', endLocation: '',
                    distanceKm: 10, estimatedDurationMinutes: 30, minRangeKm: 5,
                    nonAcBaseFare: 1000, nonAcRatePerKm: 100, acBaseFare: 1200, acRatePerKm: 150,
                    defaultMonthlyFee: 1500, description: '', isActive: true,
                  })}
                >
                  <FiPlus /> Add Route
                </button>
              </div>
              {filteredRoutes.length === 0 ? (
                <EmptyState title="No routes configured" description="Create your first bus route to add pickup stops." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Route</th>
                        <th>Path</th>
                        <th>Default Fee</th>
                        <th>Stops / Students</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRoutes.map(r => (
                        <tr
                          key={r.routeId}
                          style={{ background: selectedRouteId === r.routeId ? '#f0fdf4' : undefined, cursor: 'pointer' }}
                          onClick={() => setSelectedRouteId(r.routeId)}
                        >
                          <td><strong>{r.routeNumber}</strong><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{r.routeName}</div></td>
                          <td>{r.startLocation} → {r.endLocation} ({r.distanceKm} km)</td>
                          <td>{money(r.defaultMonthlyFee)}</td>
                          <td>{r.stopCount} stops · {r.assignedStudentCount} students</td>
                          <td onClick={e => e.stopPropagation()}>
                            <div className="tm-actions">
                              <button type="button" className="tm-btn" onClick={() => setRouteModal({ ...r })}><FiEdit2 /></button>
                              <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteRoute(r.routeId, selectedCollegeId), 'Route deleted.')}><FiTrash2 /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tm-card">
              <div className="tm-toolbar">
                <h3 style={{ margin: 0 }}>
                  Pickup Points {selectedRouteId ? `(${routes.find(r => r.routeId === selectedRouteId)?.routeNumber || ''})` : ''}
                </h3>
                <button
                  type="button"
                  className="tm-btn primary"
                  disabled={!selectedRouteId}
                  onClick={() => setStopModal({
                    routeId: selectedRouteId, stopName: '', stopAddress: '',
                    stopOrder: pickupPoints.length + 1, pickupTime: '07:30', dropTime: '17:00',
                    distanceFromCollege: 5, monthlyFee: '', isActive: true,
                  })}
                >
                  <FiPlus /> Add Stop
                </button>
              </div>
              {!selectedRouteId ? (
                <EmptyState title="Select a route" description="Click any route on the left to manage its pickup points." />
              ) : pickupPoints.length === 0 ? (
                <EmptyState title="No stops on this route" description="Add pickup stops with timings and optional stop-wise monthly fee." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Stop</th>
                        <th>Pickup / Drop</th>
                        <th>Fee</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pickupPoints.map(p => (
                        <tr key={p.pickupPointId}>
                          <td>{p.stopOrder}</td>
                          <td><strong>{p.stopName}</strong><div style={{ fontSize: '0.75rem', color: '#64748b' }}>{p.stopAddress || '—'}</div></td>
                          <td>{p.pickupTime || '—'} / {p.dropTime || '—'}</td>
                          <td>{p.monthlyFee != null ? money(p.monthlyFee) : 'Route default'}</td>
                          <td>
                            <div className="tm-actions">
                              <button type="button" className="tm-btn" onClick={() => setStopModal({ ...p })}><FiEdit2 /></button>
                              <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deletePickupPoint(p.pickupPointId, selectedCollegeId), 'Pickup point deleted.')}><FiTrash2 /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'vehicles' && (
          <div className="tm-card">
            <div className="tm-toolbar">
              <div className="tm-search">
                <FiSearch />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vehicles..." />
              </div>
              <button
                type="button"
                className="tm-btn primary"
                onClick={() => setVehicleModal({
                  vehicleNumber: '', registrationNumber: '', vehicleName: '', vehicleType: 'Bus',
                  capacity: 40, maximumCapacity: 45, make: '', model: '', yearOfManufacture: 2024,
                  isAc: false, gpsDeviceId: '', insuranceNumber: '',
                  insuranceExpiry: '', fitnessExpiry: '', pollutionExpiry: '', roadTaxExpiry: '', isActive: true,
                })}
              >
                <FiPlus /> Add Vehicle
              </button>
            </div>
            {filteredVehicles.length === 0 ? (
              <EmptyState title="No vehicles registered" description="Add buses, vans, or cabs to your transport fleet." />
            ) : (
              <div className="tm-table-wrap">
                <table className="tm-table">
                  <thead>
                    <tr>
                      <th>Vehicle No</th>
                      <th>Type / AC</th>
                      <th>Capacity</th>
                      <th>GPS</th>
                      <th>Insurance / Fitness Expiry</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredVehicles.map(v => (
                      <tr key={v.vehicleId}>
                        <td><strong>{v.vehicleNumber}</strong><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{v.vehicleName || v.make || '—'}</div></td>
                        <td>{v.vehicleType} {v.isAc ? '· AC' : '· Non-AC'}</td>
                        <td>{v.capacity}{v.maximumCapacity ? ` (Max ${v.maximumCapacity})` : ''}</td>
                        <td>{v.gpsDeviceId || '—'}</td>
                        <td>
                          <div className="tm-actions">
                            {complianceBadge(v.insuranceExpiry, 'Ins')}
                            {complianceBadge(v.fitnessExpiry, 'Fit')}
                          </div>
                        </td>
                        <td><span className={`tm-badge ${v.isActive ? '' : 'muted'}`}>{v.isActive ? 'Active' : 'Inactive'}</span></td>
                        <td>
                          <div className="tm-actions">
                            <button type="button" className="tm-btn" onClick={() => setVehicleModal({
                              ...v,
                              insuranceExpiry: dateInput(v.insuranceExpiry),
                              fitnessExpiry: dateInput(v.fitnessExpiry),
                              pollutionExpiry: dateInput(v.pollutionExpiry),
                              roadTaxExpiry: dateInput(v.roadTaxExpiry),
                            })}><FiEdit2 /></button>
                            <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteVehicle(v.vehicleId, selectedCollegeId), 'Vehicle deleted.')}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'staff' && (
          <div className="tm-split">
            <div className="tm-card">
              <div className="tm-toolbar">
                <div>
                  <h3 style={{ margin: 0 }}>Drivers (Synced from Staff)</h3>
                  <small style={{ color: '#64748b' }}>Drivers are linked directly to Faculty &amp; Staff records.</small>
                </div>
                <button
                  type="button"
                  className="tm-btn primary"
                  onClick={() => setSyncModal({ role: 'driver', staffId: staffCandidates[0]?.staffId || '', licenseNo: '', licenseExpiry: '' })}
                >
                  <FiPlus /> Sync Driver from Staff
                </button>
              </div>
              {filteredDrivers.length === 0 ? (
                <EmptyState title="No drivers synced" description="Click Sync Driver from Staff to link an existing employee." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Driver</th>
                        <th>Employee Code</th>
                        <th>License</th>
                        <th>Mobile</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDrivers.map(d => (
                        <tr key={d.driverId}>
                          <td><strong>{d.driverName}</strong></td>
                          <td>{d.employeeId || '—'}</td>
                          <td>{d.licenseNo || 'Pending'}{d.licenseExpiry ? ` (${displayDate(d.licenseExpiry)})` : ''}</td>
                          <td>{d.mobileNo || '—'}</td>
                          <td>
                            <div className="tm-actions">
                              <button type="button" className="tm-btn" onClick={() => setDriverModal({ ...d, licenseExpiry: dateInput(d.licenseExpiry) })}><FiEdit2 /></button>
                              <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteDriver(d.driverId, selectedCollegeId), 'Driver removed.')}><FiTrash2 /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tm-card">
              <div className="tm-toolbar">
                <div>
                  <h3 style={{ margin: 0 }}>Bus Attendants (Synced from Staff)</h3>
                  <small style={{ color: '#64748b' }}>Attendants are linked directly to Faculty &amp; Staff records.</small>
                </div>
                <button
                  type="button"
                  className="tm-btn primary"
                  onClick={() => setSyncModal({ role: 'attendant', staffId: staffCandidates[0]?.staffId || '' })}
                >
                  <FiPlus /> Sync Attendant
                </button>
              </div>
              {filteredAttendants.length === 0 ? (
                <EmptyState title="No attendants synced" description="Click Sync Attendant to link an employee as a bus attendant." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Attendant</th>
                        <th>Employee Code</th>
                        <th>Mobile</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAttendants.map(a => (
                        <tr key={a.attendantId}>
                          <td><strong>{a.attendantName}</strong></td>
                          <td>{a.employeeId || '—'}</td>
                          <td>{a.mobileNo || '—'}</td>
                          <td>
                            <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteAttendant(a.attendantId, selectedCollegeId), 'Attendant removed.')}><FiTrash2 /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'assignments' && (
          <div className="tm-card">
            <div className="tm-toolbar">
              <h3 style={{ margin: 0 }}>Vehicle-Route-Driver Assignments</h3>
              <button
                type="button"
                className="tm-btn primary"
                onClick={() => setVehAssignModal({
                  vehicleId: vehicles[0]?.vehicleId || '',
                  routeId: routes[0]?.routeId || '',
                  driverId: drivers[0]?.driverId || '',
                  attendantId: '',
                  effectiveFrom: '',
                  effectiveTo: '',
                  remarks: '',
                  isActive: true,
                })}
              >
                <FiPlus /> Assign Vehicle
              </button>
            </div>
            {vehicleAssignments.length === 0 ? (
              <EmptyState title="No vehicle assignments" description="Link a vehicle, route, and driver together." />
            ) : (
              <div className="tm-table-wrap">
                <table className="tm-table">
                  <thead>
                    <tr>
                      <th>Vehicle</th>
                      <th>Route</th>
                      <th>Driver</th>
                      <th>Attendant</th>
                      <th>Seats</th>
                      <th>Effective</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehicleAssignments.map(a => (
                      <tr key={a.assignmentId}>
                        <td><strong>{a.vehicleNumber}</strong></td>
                        <td>{a.routeNumber} — {a.routeName}</td>
                        <td>{a.driverName}</td>
                        <td>{a.attendantName || '—'}</td>
                        <td>{a.occupiedSeats} / {a.capacity}</td>
                        <td>{displayDate(a.effectiveFrom)}</td>
                        <td>
                          <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteVehicleAssignment(a.assignmentId, selectedCollegeId), 'Assignment removed.')}><FiTrash2 /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'students' && (
          <div className="tm-split">
            <div className="tm-card">
              <div className="tm-toolbar">
                <div className="tm-search">
                  <FiSearch />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search student or route..." />
                </div>
                <select value={routeFilter} onChange={e => setRouteFilter(e.target.value)} style={{ maxWidth: '185px' }}>
                  <option value="">All Routes</option>
                  {routes.map(r => (
                    <option key={r.routeId} value={r.routeId}>{r.routeNumber} - {r.routeName}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="tm-btn"
                  onClick={() => downloadCsv(
                    'route-boarding-manifest.csv',
                    ['Student Name', 'Admission / Roll No', 'Route', 'Pickup Stop', 'Pickup Time', 'Drop Time', 'Vehicle', 'Driver', 'Type', 'Monthly Fee'],
                    filteredStudentAssignments.map(s => [
                      s.studentName,
                      s.admissionNumber || s.rollNumber || '',
                      `${s.routeNumber || ''} - ${s.routeName || ''}`.trim(),
                      s.stopName || 'Route Default',
                      s.pickupTime || '',
                      s.dropTime || '',
                      s.vehicleNumber || 'Unassigned',
                      s.driverName || '',
                      s.transportType || 'BOTH',
                      s.monthlyFee || 0,
                    ])
                  )}
                >
                  <FiDownload /> Route Manifest CSV
                </button>
                <button
                  type="button"
                  className="tm-btn"
                  onClick={() => {
                    setModalError('')
                    setGenerateFeesModal({
                      feePeriod: new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' }),
                      dueDate: '',
                      routeId: routeFilter || '',
                    })
                  }}
                >
                  <FiCreditCard /> Generate Period Fees
                </button>
                <button
                  type="button"
                  className="tm-btn primary"
                  onClick={() => {
                    const defaultRouteId = routes[0]?.routeId || ''
                    const defaultStop = pickupPoints.find(p => p.routeId === defaultRouteId)
                    const defaultVeh = vehicleAssignments.find(v => v.routeId === defaultRouteId)
                    setStuAssignModal({
                      studentId: studentCandidates[0]?.studentId || '',
                      academicYearId: selectedAcademicYearId || '',
                      routeId: defaultRouteId,
                      pickupPointId: defaultStop?.pickupPointId || '',
                      vehicleAssignmentId: defaultVeh?.assignmentId || '',
                      transportType: 'BOTH',
                      monthlyFee: '',
                      feePeriod: new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' }),
                      effectiveFrom: '',
                      remarks: '',
                      isActive: true,
                    })
                  }}
                >
                  <FiPlus /> Allocate Student
                </button>
              </div>
              {filteredStudentAssignments.length === 0 ? (
                <EmptyState title="No student allocations" description="Allocate students to a route, pickup stop, and vehicle." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Route / Stop</th>
                        <th>Vehicle</th>
                        <th>Type</th>
                        <th>Fee/Mo</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudentAssignments.map(s => (
                        <tr key={s.studentTransportId}>
                          <td><strong>{s.studentName}</strong><div style={{ fontSize: '0.75rem', color: '#64748b' }}>{s.admissionNumber || s.rollNumber || ''}</div></td>
                          <td>{s.routeNumber} · {s.stopName || 'Route Default'}</td>
                          <td>{s.vehicleNumber || 'Unassigned'}</td>
                          <td>{s.transportType}</td>
                          <td>{money(s.monthlyFee)}</td>
                          <td style={{ display: 'flex', gap: '0.35rem' }}>
                            <button type="button" className="tm-btn" title="View / Print Bus Pass" onClick={() => setBusPassModal(s)}><FiPrinter /></button>
                            <button type="button" className="tm-btn danger" title="Remove Allocation" onClick={() => runAction(() => transportApi.deleteStudentAssignment(s.studentTransportId, selectedCollegeId), 'Allocation removed.')}><FiTrash2 /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tm-card">
              <div className="tm-toolbar">
                <h3 style={{ margin: 0 }}>Transport Fee Ledger</h3>
                <div className="tm-actions">
                  {['All', 'Pending', 'Partial', 'Paid'].map(st => (
                    <button
                      key={st}
                      type="button"
                      className={`tm-btn ${feeStatusFilter === st ? 'primary' : ''}`}
                      onClick={() => setFeeStatusFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              {filteredFees.length === 0 ? (
                <EmptyState title="No transport fee bills" description="Fee bills are auto-generated when a student is allocated transport." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Period</th>
                        <th>Paid / Total</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFees.map(f => (
                        <tr key={f.transportFeeId}>
                          <td><strong>{f.studentName}</strong><div style={{ fontSize: '0.75rem', color: '#64748b' }}>{f.routeName || ''}</div></td>
                          <td>{f.feePeriod}</td>
                          <td>{money(f.paidAmount)} / {money(f.amount)}</td>
                          <td><span className={`tm-badge ${f.status === 'Paid' ? '' : 'warn'}`}>{f.status}</span></td>
                          <td>
                            {f.balanceAmount > 0 ? (
                              <button type="button" className="tm-btn primary" onClick={() => setFeeModal({ ...f, collectAmount: f.balanceAmount })}>
                                <FiCreditCard /> Collect
                              </button>
                            ) : 'Settled'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'trips' && (
          <div className="tm-split">
            <div className="tm-card">
              <div className="tm-toolbar">
                <h3 style={{ margin: 0 }}>Daily Trips</h3>
                <button
                  type="button"
                  className="tm-btn primary"
                  onClick={() => setTripModal({
                    assignmentId: vehicleAssignments[0]?.assignmentId || '',
                    tripType: 'Morning',
                    tripDate: new Date().toISOString().slice(0, 10),
                    startTime: '07:30',
                    endTime: '',
                    status: 'Scheduled',
                  })}
                >
                  <FiPlus /> Schedule Trip
                </button>
              </div>
              {trips.length === 0 ? (
                <EmptyState title="No trips scheduled" description="Create a daily trip from an active vehicle assignment to track boarding attendance." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Date / Type</th>
                        <th>Route / Vehicle</th>
                        <th>Present</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trips.map(t => (
                        <tr
                          key={t.tripId}
                          style={{ background: selectedTripId === t.tripId ? '#f0fdf4' : undefined, cursor: 'pointer' }}
                          onClick={() => setSelectedTripId(t.tripId)}
                        >
                          <td><strong>{displayDate(t.tripDate)}</strong><div style={{ fontSize: '0.75rem', color: '#64748b' }}>{t.tripType} · {t.startTime || '—'}</div></td>
                          <td>{t.routeNumber} · {t.vehicleNumber}<div style={{ fontSize: '0.75rem', color: '#64748b' }}>{t.driverName}</div></td>
                          <td>{t.studentsPresent}</td>
                          <td><span className={`tm-badge ${t.status === 'Completed' ? '' : t.status === 'Cancelled' ? 'muted' : 'warn'}`}>{t.status}</span></td>
                          <td onClick={e => e.stopPropagation()}>
                            <div className="tm-actions">
                              {t.status === 'Scheduled' && (
                                <button type="button" className="tm-btn" onClick={() => runAction(() => transportApi.updateTripStatus(t.tripId, { status: 'In Progress' }, selectedCollegeId), 'Trip started.')}>Start</button>
                              )}
                              {t.status !== 'Completed' && t.status !== 'Cancelled' && (
                                <button type="button" className="tm-btn primary" onClick={() => runAction(() => transportApi.updateTripStatus(t.tripId, { status: 'Completed', endTime: new Date().toTimeString().slice(0, 5) }, selectedCollegeId), 'Trip completed.')}>Complete</button>
                              )}
                              <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteTrip(t.tripId, selectedCollegeId), 'Trip deleted.')}><FiTrash2 /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tm-card">
              <div className="tm-toolbar">
                <h3 style={{ margin: 0 }}>Boarding Attendance</h3>
                <div className="tm-actions">
                  <button
                    type="button"
                    className="tm-btn"
                    disabled={!selectedTripId || tripAttendance.length === 0 || saving}
                    onClick={() => setTripAttendance(prev => prev.map(row => ({ ...row, status: 'Boarded' })))}
                  >
                    Mark All Boarded
                  </button>
                  <button
                    type="button"
                    className="tm-btn primary"
                    disabled={!selectedTripId || tripAttendance.length === 0 || saving}
                    onClick={() => runAction(
                      () => transportApi.saveTripAttendance(selectedTripId, {
                        items: tripAttendance.map(row => ({
                          studentId: row.studentId,
                          pickupPointId: row.pickupPointId,
                          status: row.status,
                        })),
                      }, selectedCollegeId),
                      'Boarding attendance saved.'
                    )}
                  >
                    Save Attendance
                  </button>
                </div>
              </div>
              {!selectedTripId ? (
                <EmptyState title="Select a trip" description="Click any trip on the left to mark student boarding attendance." />
              ) : tripAttendance.length === 0 ? (
                <EmptyState title="No students assigned" description="No active students are allocated to this trip's route/vehicle yet." />
              ) : (
                <div className="tm-table-wrap">
                  <table className="tm-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Stop</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tripAttendance.map(row => (
                        <tr key={row.studentId}>
                          <td><strong>{row.studentName}</strong><div style={{ fontSize: '0.75rem', color: '#64748b' }}>{row.admissionNumber || ''}</div></td>
                          <td>{row.stopName || 'Route Default'}</td>
                          <td>
                            <select
                              value={row.status}
                              onChange={e => setTripAttendance(prev => prev.map(item => (item.studentId === row.studentId ? { ...item, status: e.target.value } : item)))}
                            >
                              <option value="Pending">Pending</option>
                              <option value="Boarded">Boarded</option>
                              <option value="Dropped">Dropped</option>
                              <option value="Absent">Absent</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'maintenance' && (
          <div className="tm-card">
            <div className="tm-toolbar">
              <div className="tm-search">
                <FiSearch />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search vehicle or service..." />
              </div>
              <button
                type="button"
                className="tm-btn primary"
                onClick={() => setMaintenanceModal({
                  vehicleId: vehicles[0]?.vehicleId || '',
                  serviceType: '',
                  serviceDate: new Date().toISOString().slice(0, 10),
                  cost: 0,
                  vendorCenter: '',
                  nextServiceDue: '',
                  remarks: '',
                  isActive: true,
                })}
              >
                <FiPlus /> Log Maintenance
              </button>
            </div>
            {maintenances.length === 0 ? (
              <EmptyState title="No maintenance logs" description="Log vehicle servicing, tyre changes, repairs, or inspections." />
            ) : (
              <div className="tm-table-wrap">
                <table className="tm-table">
                  <thead>
                    <tr>
                      <th>Vehicle</th>
                      <th>Service Type</th>
                      <th>Service Date</th>
                      <th>Cost</th>
                      <th>Vendor</th>
                      <th>Next Due</th>
                      <th>Alert Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {maintenances.filter(m => !q || `${m.vehicleNumber || ''} ${m.serviceType} ${m.vendorCenter || ''}`.toLowerCase().includes(q)).map(m => (
                      <tr key={m.maintenanceId}>
                        <td><strong>{m.vehicleNumber}</strong></td>
                        <td>{m.serviceType}</td>
                        <td>{displayDate(m.serviceDate)}</td>
                        <td>{money(m.cost)}</td>
                        <td>{m.vendorCenter || '—'}</td>
                        <td>{displayDate(m.nextServiceDue)}</td>
                        <td><span className={`tm-badge ${m.isActive ? 'warn' : ''}`}>{m.isActive ? 'Open' : 'Closed'}</span></td>
                        <td>
                          <div className="tm-actions">
                            <button type="button" className="tm-btn" onClick={() => setMaintenanceModal({ ...m, serviceDate: dateInput(m.serviceDate), nextServiceDue: dateInput(m.nextServiceDue) })}><FiEdit2 /></button>
                            <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteMaintenance(m.maintenanceId, selectedCollegeId), 'Maintenance log deleted.')}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'reports' && (
          <>
            <div className="tm-kpi-grid">
              <div className="tm-kpi-card"><span className="tm-kpi-label">Total Fee Billed</span><span className="tm-kpi-value">{money(dashboard?.totalFeeAmount)}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Fee Collected</span><span className="tm-kpi-value">{money(dashboard?.paidFeeAmount)}</span></div>
              <div className="tm-kpi-card"><span className="tm-kpi-label">Fee Pending</span><span className="tm-kpi-value">{money(dashboard?.pendingFeeAmount)}</span></div>
              <div className="tm-kpi-card">
                <span className="tm-kpi-label">Maintenance Spend</span>
                <span className="tm-kpi-value">{money(maintenances.reduce((sum, m) => sum + Number(m.cost || 0), 0))}</span>
              </div>
            </div>

            <div className="tm-split">
              <div className="tm-card">
                <div className="tm-toolbar">
                  <h3 style={{ margin: 0 }}>Vehicle Occupancy Report</h3>
                  <div className="tm-actions">
                    <button
                      type="button"
                      className="tm-btn"
                      onClick={() => downloadCsv(
                        'transport-occupancy-report.csv',
                        ['Vehicle', 'Route', 'Driver', 'Attendant', 'Occupied', 'Capacity', 'Occupancy %'],
                        vehicleAssignments.map(a => [
                          a.vehicleNumber,
                          `${a.routeNumber} - ${a.routeName}`,
                          a.driverName,
                          a.attendantName || '',
                          a.occupiedSeats,
                          a.capacity,
                          a.capacity > 0 ? `${Math.round((a.occupiedSeats / a.capacity) * 100)}%` : '0%',
                        ])
                      )}
                    >
                      <FiDownload /> Occupancy CSV
                    </button>
                    <button type="button" className="tm-btn primary" onClick={() => window.print()}>
                      <FiPrinter /> Print / Save PDF
                    </button>
                  </div>
                </div>
                {vehicleAssignments.length === 0 ? (
                  <EmptyState title="No occupancy data" description="Assign vehicles to routes to view seat utilization." />
                ) : (
                  <div className="tm-table-wrap">
                    <table className="tm-table">
                      <thead>
                        <tr>
                          <th>Vehicle</th>
                          <th>Route</th>
                          <th>Seats</th>
                          <th>Occupancy %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vehicleAssignments.map(a => {
                          const pct = a.capacity > 0 ? Math.round((a.occupiedSeats / a.capacity) * 100) : 0
                          return (
                            <tr key={a.assignmentId}>
                              <td><strong>{a.vehicleNumber}</strong></td>
                              <td>{a.routeNumber} — {a.routeName}</td>
                              <td>{a.occupiedSeats} / {a.capacity}</td>
                              <td><span className={`tm-badge ${pct >= 90 ? 'warn' : ''}`}>{pct}%</span></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="tm-card">
                <div className="tm-toolbar">
                  <h3 style={{ margin: 0 }}>Fleet GPS &amp; Compliance Alerts</h3>
                  <button
                    type="button"
                    className="tm-btn"
                    onClick={() => downloadCsv(
                      'transport-cost-maintenance-report.csv',
                      ['Vehicle', 'Service Type', 'Service Date', 'Cost', 'Vendor', 'Next Due', 'Status'],
                      maintenances.map(m => [
                        m.vehicleNumber,
                        m.serviceType,
                        dateInput(m.serviceDate),
                        m.cost,
                        m.vendorCenter || '',
                        dateInput(m.nextServiceDue),
                        m.isActive ? 'Open' : 'Closed',
                      ])
                    )}
                  >
                    <FiDownload /> Cost CSV
                  </button>
                </div>
                {vehicles.length === 0 ? (
                  <EmptyState title="No fleet vehicles" description="Add vehicles to monitor GPS device IDs and compliance expiry dates." />
                ) : (
                  <div className="tm-table-wrap">
                    <table className="tm-table">
                      <thead>
                        <tr>
                          <th>Vehicle</th>
                          <th>GPS Device</th>
                          <th>Insurance / Fitness</th>
                          <th>Latest Trip</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vehicles.map(v => {
                          const latestTrip = trips.find(t => t.vehicleId === v.vehicleId)
                          return (
                            <tr key={v.vehicleId}>
                              <td><strong>{v.vehicleNumber}</strong></td>
                              <td>{v.gpsDeviceId || 'Not Linked'}</td>
                              <td>
                          <div className="tm-actions">
                            {complianceBadge(v.insuranceExpiry, 'Ins')}
                            {complianceBadge(v.fitnessExpiry, 'Fit')}
                          </div>
                        </td>
                              <td>
                                {latestTrip ? (
                                  <span className={`tm-badge ${latestTrip.status === 'Completed' ? '' : 'warn'}`}>
                                    {latestTrip.status} ({displayDate(latestTrip.tripDate)})
                                  </span>
                                ) : 'No Trips'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="tm-split">
              <div className="tm-card">
                <div className="tm-toolbar">
                  <h3 style={{ margin: 0 }}>Live GPS Map (OpenStreetMap + SignalR)</h3>
                  {vehicles.length > 0 && (
                    <button
                      type="button"
                      className="tm-btn primary"
                      disabled={saving}
                      onClick={() => {
                        const targetVehicle = vehicles.find(v => v.vehicleId === selectedGpsVehicleId) || vehicles[0]
                        const activeTrip = trips.find(t => t.vehicleId === targetVehicle.vehicleId)
                        const sendPing = (lat, lng) => runAction(
                          () => transportApi.sendGpsPing({
                            vehicleId: targetVehicle.vehicleId,
                            tripId: activeTrip?.tripId || null,
                            latitude: lat,
                            longitude: lng,
                            speedKmh: 38.5,
                            locationLabel: `${targetVehicle.vehicleNumber} Live Ping`,
                          }, selectedCollegeId),
                          `Live GPS ping recorded for ${targetVehicle.vehicleNumber}.`
                        )
                        if (navigator.geolocation) {
                          navigator.geolocation.getCurrentPosition(
                            pos => sendPing(pos.coords.latitude, pos.coords.longitude),
                            () => sendPing(14.6819, 77.6006),
                            { timeout: 3000 }
                          )
                        } else {
                          sendPing(14.6819, 77.6006)
                        }
                      }}
                    >
                      <FiMapPin /> Send Live GPS Ping
                    </button>
                  )}
                </div>
                {liveGps.length === 0 ? (
                  <EmptyState title="No GPS pings yet" description="Click 'Send Live GPS Ping' or let the driver share live location from Transport Duty." />
                ) : (() => {
                  const activeGps = liveGps.find(g => g.vehicleId === selectedGpsVehicleId) || liveGps[0]
                  const mapUrl = openStreetMapEmbedUrl(activeGps.latitude, activeGps.longitude)
                  return (
                    <>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <select value={activeGps.vehicleId} onChange={e => setSelectedGpsVehicleId(Number(e.target.value))}>
                          {liveGps.map(g => (
                            <option key={g.vehicleId} value={g.vehicleId}>{g.vehicleNumber} — {g.locationLabel || 'Live'}</option>
                          ))}
                        </select>
                        <small style={{ color: '#475569' }}>
                          Lat: {Number(activeGps.latitude).toFixed(5)}, Lng: {Number(activeGps.longitude).toFixed(5)} · {activeGps.speedKmh} km/h
                        </small>
                      </div>
                      {mapUrl && (
                        <iframe
                          title="Live Bus GPS Map"
                          src={mapUrl}
                          style={{ width: '100%', height: '260px', border: '1px solid #e2e8f0', borderRadius: '0.65rem' }}
                        />
                      )}
                    </>
                  )
                })()}
              </div>

              <div className="tm-card">
                <div className="tm-toolbar">
                  <h3 style={{ margin: 0 }}>Real-Time SignalR Transport Alerts</h3>
                </div>
                {notifications.length === 0 ? (
                  <EmptyState title="No alerts yet" description="Trip starts, completions, and student boarding updates broadcast here in real time." />
                ) : (
                  <div className="tm-table-wrap">
                    <table className="tm-table">
                      <thead>
                        <tr>
                          <th>Event</th>
                          <th>Message</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {notifications.slice(0, 10).map((n, idx) => (
                          <tr key={n.notificationId || idx}>
                            <td><span className="tm-badge">{n.title}</span></td>
                            <td>{n.message}</td>
                            <td>{n.createdAt ? new Date(n.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Route Modal */}
      {routeModal && (
        <div className="tm-modal-backdrop" onClick={() => { setModalError(''); setRouteModal(null) }}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{routeModal.routeId ? 'Edit Route' : 'Add Route'}</h3>
            {modalError && <div className="tm-banner error" style={{ marginBottom: '0.75rem' }}>{modalError}</div>}
            <form
              onSubmit={async e => {
                e.preventDefault()
                const routeNumber = String(routeModal.routeNumber || '').trim().toUpperCase()
                const routeName = String(routeModal.routeName || '').trim()
                const startLoc = String(routeModal.startLocation || '').trim()
                const endLoc = String(routeModal.endLocation || '').trim()
                const dist = Number(routeModal.distanceKm)
                const fee = Number(routeModal.defaultMonthlyFee)

                if (!/^[A-Z0-9-]{2,15}$/.test(routeNumber)) {
                  setModalError('Route Number must be 2–15 characters (letters, numbers, or hyphens, e.g. R-01).')
                  return
                }
                if (routeName.length < 2 || routeName.length > 80) {
                  setModalError('Route Name must be 2–80 characters.')
                  return
                }
                if (startLoc.length < 2 || endLoc.length < 2) {
                  setModalError('Start Location and End Location must be at least 2 characters.')
                  return
                }
                if (startLoc.toLowerCase() === endLoc.toLowerCase()) {
                  setModalError('Start Location and End Location cannot be the same.')
                  return
                }
                if (!Number.isFinite(dist) || dist < 0.5 || dist > 300) {
                  setModalError('Distance must be between 0.5 and 300 km.')
                  return
                }
                if (!Number.isFinite(fee) || fee < 100 || fee > 50000) {
                  setModalError('Default Monthly Fee must be between ₹100 and ₹50,000.')
                  return
                }

                setModalError('')
                const payload = {
                  ...routeModal,
                  routeNumber,
                  routeName,
                  startLocation: startLoc,
                  endLocation: endLoc,
                  distanceKm: dist,
                  minRangeKm: Number(routeModal.minRangeKm ?? 5),
                  nonAcBaseFare: Number(routeModal.nonAcBaseFare ?? 1000),
                  nonAcRatePerKm: Number(routeModal.nonAcRatePerKm ?? 100),
                  estimatedDurationMinutes: Number(routeModal.estimatedDurationMinutes || 30),
                  defaultMonthlyFee: fee,
                }
                const ok = await runAction(
                  () => (routeModal.routeId
                    ? transportApi.updateRoute(routeModal.routeId, payload, selectedCollegeId)
                    : transportApi.createRoute(payload, selectedCollegeId)),
                  routeModal.routeId ? 'Route updated.' : 'Route created.'
                )
                if (ok) setRouteModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Route Number *</label>
                  <input
                    required
                    maxLength={15}
                    placeholder="e.g. R-01"
                    value={routeModal.routeNumber}
                    onChange={e => { setModalError(''); setRouteModal({ ...routeModal, routeNumber: e.target.value.toUpperCase() }) }}
                  />
                </div>
                <div className="tm-field">
                  <label>Route Name *</label>
                  <input
                    required
                    maxLength={80}
                    placeholder="e.g. Anantapur Express"
                    value={routeModal.routeName}
                    onChange={e => { setModalError(''); setRouteModal({ ...routeModal, routeName: e.target.value }) }}
                  />
                </div>
                <div className="tm-field">
                  <label>Start Location *</label>
                  <input
                    required
                    maxLength={80}
                    value={routeModal.startLocation}
                    onChange={e => { setModalError(''); setRouteModal({ ...routeModal, startLocation: e.target.value }) }}
                  />
                </div>
                <div className="tm-field">
                  <label>End Location *</label>
                  <input
                    required
                    maxLength={80}
                    value={routeModal.endLocation}
                    onChange={e => { setModalError(''); setRouteModal({ ...routeModal, endLocation: e.target.value }) }}
                  />
                </div>
                <div className="tm-field">
                  <label>Distance (km) *</label>
                  <input
                    type="number"
                    min="0.5"
                    max="300"
                    step="0.1"
                    required
                    value={routeModal.distanceKm}
                    onChange={e => {
                      const nextDist = e.target.value
                      const autoFee = computeDistanceFare(nextDist, routeModal.minRangeKm ?? 5, routeModal.nonAcBaseFare ?? 1000, routeModal.nonAcRatePerKm ?? 100)
                      setModalError('')
                      setRouteModal({ ...routeModal, distanceKm: nextDist, defaultMonthlyFee: autoFee })
                    }}
                  />
                </div>
                <div className="tm-field">
                  <label>Base Range (km) / Base Fare (₹)</label>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={routeModal.minRangeKm ?? 5}
                      title="Base km covered by Base Fare"
                      onChange={e => {
                        const minR = e.target.value
                        const autoFee = computeDistanceFare(routeModal.distanceKm, minR, routeModal.nonAcBaseFare ?? 1000, routeModal.nonAcRatePerKm ?? 100)
                        setRouteModal({ ...routeModal, minRangeKm: minR, defaultMonthlyFee: autoFee })
                      }}
                    />
                    <input
                      type="number"
                      min="0"
                      max="20000"
                      value={routeModal.nonAcBaseFare ?? 1000}
                      title="Base Monthly Fare (₹)"
                      onChange={e => {
                        const base = e.target.value
                        const autoFee = computeDistanceFare(routeModal.distanceKm, routeModal.minRangeKm ?? 5, base, routeModal.nonAcRatePerKm ?? 100)
                        setRouteModal({ ...routeModal, nonAcBaseFare: base, defaultMonthlyFee: autoFee })
                      }}
                    />
                  </div>
                </div>
                <div className="tm-field">
                  <label>Extra Rate / km (₹)</label>
                  <input
                    type="number"
                    min="0"
                    max="2000"
                    value={routeModal.nonAcRatePerKm ?? 100}
                    onChange={e => {
                      const rate = e.target.value
                      const autoFee = computeDistanceFare(routeModal.distanceKm, routeModal.minRangeKm ?? 5, routeModal.nonAcBaseFare ?? 1000, rate)
                      setRouteModal({ ...routeModal, nonAcRatePerKm: rate, defaultMonthlyFee: autoFee })
                    }}
                  />
                </div>
                <div className="tm-field">
                  <label>Default Monthly Fee (₹) *</label>
                  <input
                    type="number"
                    min="100"
                    max="50000"
                    step="1"
                    required
                    value={routeModal.defaultMonthlyFee}
                    onChange={e => { setModalError(''); setRouteModal({ ...routeModal, defaultMonthlyFee: e.target.value }) }}
                  />
                  <small style={{ color: '#64748b' }}>
                    Auto-calculated: ₹{routeModal.nonAcBaseFare ?? 1000} (first {routeModal.minRangeKm ?? 5} km) + ₹{routeModal.nonAcRatePerKm ?? 100}/km extra
                  </small>
                </div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => { setModalError(''); setRouteModal(null) }}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Route'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pickup Point Modal */}
      {stopModal && (
        <div className="tm-modal-backdrop" onClick={() => { setModalError(''); setStopModal(null) }}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{stopModal.pickupPointId ? 'Edit Pickup Stop' : 'Add Pickup Stop'}</h3>
            {modalError && <div className="tm-banner error" style={{ marginBottom: '0.75rem' }}>{modalError}</div>}
            <form
              onSubmit={async e => {
                e.preventDefault()
                const stopName = String(stopModal.stopName || '').trim()
                if (stopName.length < 2 || stopName.length > 80) {
                  setModalError('Stop Name must be 2–80 characters.')
                  return
                }
                if (stopModal.monthlyFee !== '' && stopModal.monthlyFee != null && (Number(stopModal.monthlyFee) < 100 || Number(stopModal.monthlyFee) > 50000)) {
                  setModalError('Stop Monthly Fee must be between ₹100 and ₹50,000 (or leave blank for route default).')
                  return
                }
                setModalError('')
                const payload = {
                  ...stopModal,
                  stopName,
                  routeId: Number(stopModal.routeId),
                  stopOrder: Number(stopModal.stopOrder || 1),
                  distanceFromCollege: stopModal.distanceFromCollege === '' ? null : Number(stopModal.distanceFromCollege),
                  monthlyFee: stopModal.monthlyFee === '' || stopModal.monthlyFee == null ? null : Number(stopModal.monthlyFee),
                }
                const ok = await runAction(
                  () => (stopModal.pickupPointId
                    ? transportApi.updatePickupPoint(stopModal.pickupPointId, payload, selectedCollegeId)
                    : transportApi.createPickupPoint(payload, selectedCollegeId)),
                  stopModal.pickupPointId ? 'Pickup point updated.' : 'Pickup point added.'
                )
                if (ok) setStopModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field"><label>Stop Name *</label><input required maxLength={80} value={stopModal.stopName} onChange={e => { setModalError(''); setStopModal({ ...stopModal, stopName: e.target.value }) }} /></div>
                <div className="tm-field"><label>Stop Order *</label><input type="number" min="1" max="100" required value={stopModal.stopOrder} onChange={e => setStopModal({ ...stopModal, stopOrder: e.target.value })} /></div>
                <div className="tm-field"><label>Pickup Time</label><input maxLength={15} value={stopModal.pickupTime || ''} onChange={e => setStopModal({ ...stopModal, pickupTime: e.target.value })} placeholder="07:30" /></div>
                <div className="tm-field"><label>Drop Time</label><input maxLength={15} value={stopModal.dropTime || ''} onChange={e => setStopModal({ ...stopModal, dropTime: e.target.value })} placeholder="17:15" /></div>
                <div className="tm-field">
                  <label>Distance from College (km)</label>
                  <input
                    type="number"
                    min="0.5"
                    max="300"
                    step="0.1"
                    value={stopModal.distanceFromCollege ?? ''}
                    onChange={e => {
                      const d = e.target.value
                      const parentRoute = routes.find(r => r.routeId === Number(stopModal.routeId))
                      const autoFee = d === '' ? '' : computeDistanceFare(d, parentRoute?.minRangeKm ?? 5, parentRoute?.nonAcBaseFare ?? 1000, parentRoute?.nonAcRatePerKm ?? 100)
                      setStopModal({ ...stopModal, distanceFromCollege: d, monthlyFee: autoFee })
                    }}
                  />
                </div>
                <div className="tm-field"><label>Monthly Fee Override (₹)</label><input type="number" min="100" max="50000" value={stopModal.monthlyFee ?? ''} onChange={e => { setModalError(''); setStopModal({ ...stopModal, monthlyFee: e.target.value }) }} placeholder="Auto from distance or route default" /></div>
                <div className="tm-field"><label>Address / Landmark</label><input maxLength={150} value={stopModal.stopAddress || ''} onChange={e => setStopModal({ ...stopModal, stopAddress: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => { setModalError(''); setStopModal(null) }}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Stop'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vehicle Modal */}
      {vehicleModal && (
        <div className="tm-modal-backdrop" onClick={() => { setModalError(''); setVehicleModal(null) }}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{vehicleModal.vehicleId ? 'Edit Vehicle' : 'Add Vehicle'}</h3>
            {modalError && <div className="tm-banner error" style={{ marginBottom: '0.75rem' }}>{modalError}</div>}
            <form
              onSubmit={async e => {
                e.preventDefault()
                const vehicleNumber = String(vehicleModal.vehicleNumber || '').trim().toUpperCase()
                const cap = Number(vehicleModal.capacity)
                if (!/^[A-Z0-9-]{4,15}$/.test(vehicleNumber)) {
                  setModalError('Vehicle Number must be 4–15 alphanumeric characters (e.g. AP02TB1001).')
                  return
                }
                if (!Number.isFinite(cap) || cap < 4 || cap > 100) {
                  setModalError('Seating Capacity must be between 4 and 100.')
                  return
                }
                setModalError('')
                const payload = {
                  ...vehicleModal,
                  vehicleNumber,
                  capacity: cap,
                  maximumCapacity: vehicleModal.maximumCapacity ? Number(vehicleModal.maximumCapacity) : null,
                  yearOfManufacture: vehicleModal.yearOfManufacture ? Number(vehicleModal.yearOfManufacture) : null,
                  insuranceExpiry: vehicleModal.insuranceExpiry || null,
                  fitnessExpiry: vehicleModal.fitnessExpiry || null,
                  pollutionExpiry: vehicleModal.pollutionExpiry || null,
                  roadTaxExpiry: vehicleModal.roadTaxExpiry || null,
                }
                const ok = await runAction(
                  () => (vehicleModal.vehicleId
                    ? transportApi.updateVehicle(vehicleModal.vehicleId, payload, selectedCollegeId)
                    : transportApi.createVehicle(payload, selectedCollegeId)),
                  vehicleModal.vehicleId ? 'Vehicle updated.' : 'Vehicle created.'
                )
                if (ok) setVehicleModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field"><label>Vehicle Number *</label><input required maxLength={15} value={vehicleModal.vehicleNumber} onChange={e => { setModalError(''); setVehicleModal({ ...vehicleModal, vehicleNumber: e.target.value.toUpperCase() }) }} placeholder="AP02TB1234" /></div>
                <div className="tm-field"><label>Vehicle Name</label><input maxLength={80} value={vehicleModal.vehicleName || ''} onChange={e => setVehicleModal({ ...vehicleModal, vehicleName: e.target.value })} placeholder="Ashok Leyland Bus 01" /></div>
                <div className="tm-field">
                  <label>Type</label>
                  <select value={vehicleModal.vehicleType} onChange={e => setVehicleModal({ ...vehicleModal, vehicleType: e.target.value })}>
                    <option value="Bus">Bus</option>
                    <option value="MiniBus">MiniBus</option>
                    <option value="Van">Van</option>
                    <option value="Cab">Cab</option>
                  </select>
                </div>
                <div className="tm-field"><label>Seating Capacity *</label><input type="number" min="4" max="100" required value={vehicleModal.capacity} onChange={e => { setModalError(''); setVehicleModal({ ...vehicleModal, capacity: e.target.value }) }} /></div>
                <div className="tm-field"><label>GPS Device ID</label><input maxLength={40} value={vehicleModal.gpsDeviceId || ''} onChange={e => setVehicleModal({ ...vehicleModal, gpsDeviceId: e.target.value })} /></div>
                <div className="tm-field"><label>Insurance Expiry</label><input type="date" value={vehicleModal.insuranceExpiry || ''} onChange={e => setVehicleModal({ ...vehicleModal, insuranceExpiry: e.target.value })} /></div>
                <div className="tm-field"><label>Fitness Expiry</label><input type="date" value={vehicleModal.fitnessExpiry || ''} onChange={e => setVehicleModal({ ...vehicleModal, fitnessExpiry: e.target.value })} /></div>
                <div className="tm-field"><label>AC Coach?</label><select value={vehicleModal.isAc ? 'yes' : 'no'} onChange={e => setVehicleModal({ ...vehicleModal, isAc: e.target.value === 'yes' })}><option value="no">Non-AC</option><option value="yes">AC</option></select></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => { setModalError(''); setVehicleModal(null) }}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Vehicle'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sync Driver/Attendant Modal */}
      {syncModal && (
        <div className="tm-modal-backdrop" onClick={() => setSyncModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Sync {syncModal.role === 'driver' ? 'Driver' : 'Attendant'} from Staff</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const payload = {
                  staffId: Number(syncModal.staffId),
                  licenseNo: syncModal.licenseNo || null,
                  licenseExpiry: syncModal.licenseExpiry || null,
                }
                const ok = await runAction(
                  () => (syncModal.role === 'driver'
                    ? transportApi.syncDriverFromStaff(payload, selectedCollegeId)
                    : transportApi.syncAttendantFromStaff(payload, selectedCollegeId)),
                  `${syncModal.role === 'driver' ? 'Driver' : 'Attendant'} synced from staff.`
                )
                if (ok) setSyncModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Select Staff Member *</label>
                  <select required value={syncModal.staffId} onChange={e => setSyncModal({ ...syncModal, staffId: e.target.value })}>
                    <option value="">-- Choose Staff --</option>
                    {staffCandidates.map(s => (
                      <option key={s.staffId} value={s.staffId}>
                        {s.employeeId} — {s.fullName} ({s.designation || 'Staff'})
                      </option>
                    ))}
                  </select>
                </div>
                {syncModal.role === 'driver' && (
                  <>
                    <div className="tm-field"><label>License Number</label><input value={syncModal.licenseNo || ''} onChange={e => setSyncModal({ ...syncModal, licenseNo: e.target.value })} /></div>
                    <div className="tm-field"><label>License Expiry</label><input type="date" value={syncModal.licenseExpiry || ''} onChange={e => setSyncModal({ ...syncModal, licenseExpiry: e.target.value })} /></div>
                  </>
                )}
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setSyncModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Syncing...' : 'Sync Staff'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Driver Modal */}
      {driverModal && (
        <div className="tm-modal-backdrop" onClick={() => setDriverModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Edit Driver: {driverModal.driverName}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const ok = await runAction(
                  () => transportApi.updateDriver(driverModal.driverId, {
                    ...driverModal,
                    licenseExpiry: driverModal.licenseExpiry || null,
                    experienceYears: driverModal.experienceYears ? Number(driverModal.experienceYears) : null,
                  }, selectedCollegeId),
                  'Driver updated.'
                )
                if (ok) setDriverModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field"><label>License Number</label><input value={driverModal.licenseNo || ''} onChange={e => setDriverModal({ ...driverModal, licenseNo: e.target.value })} /></div>
                <div className="tm-field"><label>License Expiry</label><input type="date" value={driverModal.licenseExpiry || ''} onChange={e => setDriverModal({ ...driverModal, licenseExpiry: e.target.value })} /></div>
                <div className="tm-field"><label>Mobile</label><input value={driverModal.mobileNo || ''} onChange={e => setDriverModal({ ...driverModal, mobileNo: e.target.value })} /></div>
                <div className="tm-field"><label>Blood Group</label><input value={driverModal.bloodGroup || ''} onChange={e => setDriverModal({ ...driverModal, bloodGroup: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setDriverModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Driver'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vehicle Assignment Modal */}
      {vehAssignModal && (
        <div className="tm-modal-backdrop" onClick={() => setVehAssignModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Assign Vehicle to Route</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const ok = await runAction(
                  () => transportApi.createVehicleAssignment({
                    vehicleId: Number(vehAssignModal.vehicleId),
                    routeId: Number(vehAssignModal.routeId),
                    driverId: Number(vehAssignModal.driverId),
                    attendantId: vehAssignModal.attendantId ? Number(vehAssignModal.attendantId) : null,
                    effectiveFrom: vehAssignModal.effectiveFrom || null,
                    remarks: vehAssignModal.remarks || null,
                    isActive: true,
                  }, selectedCollegeId),
                  'Vehicle assigned to route.'
                )
                if (ok) setVehAssignModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Vehicle *</label>
                  <select required value={vehAssignModal.vehicleId} onChange={e => setVehAssignModal({ ...vehAssignModal, vehicleId: e.target.value })}>
                    <option value="">-- Select Vehicle --</option>
                    {vehicles.map(v => <option key={v.vehicleId} value={v.vehicleId}>{v.vehicleNumber} ({v.capacity} seats)</option>)}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Route *</label>
                  <select required value={vehAssignModal.routeId} onChange={e => setVehAssignModal({ ...vehAssignModal, routeId: e.target.value })}>
                    <option value="">-- Select Route --</option>
                    {routes.map(r => <option key={r.routeId} value={r.routeId}>{r.routeNumber} — {r.routeName}</option>)}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Driver *</label>
                  <select required value={vehAssignModal.driverId} onChange={e => setVehAssignModal({ ...vehAssignModal, driverId: e.target.value })}>
                    <option value="">-- Select Driver --</option>
                    {drivers.map(d => <option key={d.driverId} value={d.driverId}>{d.driverName} ({d.employeeId || 'Staff'})</option>)}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Attendant (Optional)</label>
                  <select value={vehAssignModal.attendantId} onChange={e => setVehAssignModal({ ...vehAssignModal, attendantId: e.target.value })}>
                    <option value="">-- None --</option>
                    {attendants.map(a => <option key={a.attendantId} value={a.attendantId}>{a.attendantName}</option>)}
                  </select>
                </div>
                <div className="tm-field"><label>Effective From</label><input type="date" value={vehAssignModal.effectiveFrom} onChange={e => setVehAssignModal({ ...vehAssignModal, effectiveFrom: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setVehAssignModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Assign Vehicle'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Allocation Modal */}
      {stuAssignModal && (
        <div className="tm-modal-backdrop" onClick={() => setStuAssignModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Allocate Student Transport</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const ok = await runAction(
                  () => transportApi.createStudentAssignment({
                    studentId: Number(stuAssignModal.studentId),
                    academicYearId: stuAssignModal.academicYearId ? Number(stuAssignModal.academicYearId) : null,
                    routeId: Number(stuAssignModal.routeId),
                    pickupPointId: stuAssignModal.pickupPointId ? Number(stuAssignModal.pickupPointId) : null,
                    vehicleAssignmentId: stuAssignModal.vehicleAssignmentId ? Number(stuAssignModal.vehicleAssignmentId) : null,
                    transportType: stuAssignModal.transportType,
                    monthlyFee: stuAssignModal.monthlyFee === '' ? null : Number(stuAssignModal.monthlyFee),
                    feePeriod: stuAssignModal.feePeriod || null,
                    isActive: true,
                  }, selectedCollegeId),
                  'Student allocated & transport fee generated.'
                )
                if (ok) setStuAssignModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Student *</label>
                  <select required value={stuAssignModal.studentId} onChange={e => setStuAssignModal({ ...stuAssignModal, studentId: e.target.value })}>
                    <option value="">-- Select Student --</option>
                    {studentCandidates.map(s => <option key={s.studentId} value={s.studentId}>{s.admissionNumber} — {s.fullName}</option>)}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Route *</label>
                  <select
                    required
                    value={stuAssignModal.routeId}
                    onChange={e => {
                      const nextRouteId = Number(e.target.value)
                      setSelectedRouteId(nextRouteId)
                      setStuAssignModal({ ...stuAssignModal, routeId: e.target.value, pickupPointId: '', vehicleAssignmentId: '' })
                    }}
                  >
                    <option value="">-- Select Route --</option>
                    {routes.map(r => <option key={r.routeId} value={r.routeId}>{r.routeNumber} — {r.routeName}</option>)}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Pickup Stop</label>
                  <select value={stuAssignModal.pickupPointId} onChange={e => setStuAssignModal({ ...stuAssignModal, pickupPointId: e.target.value })}>
                    <option value="">-- Route Default --</option>
                    {pickupPoints.filter(p => Number(p.routeId) === Number(stuAssignModal.routeId)).map(p => (
                      <option key={p.pickupPointId} value={p.pickupPointId}>{p.stopName} ({p.pickupTime || '—'})</option>
                    ))}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Vehicle Assignment</label>
                  <select value={stuAssignModal.vehicleAssignmentId} onChange={e => setStuAssignModal({ ...stuAssignModal, vehicleAssignmentId: e.target.value })}>
                    <option value="">-- Optional --</option>
                    {vehicleAssignments.filter(v => Number(v.routeId) === Number(stuAssignModal.routeId)).map(v => (
                      <option key={v.assignmentId} value={v.assignmentId}>{v.vehicleNumber} ({v.occupiedSeats}/{v.capacity})</option>
                    ))}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Transport Type</label>
                  <select value={stuAssignModal.transportType} onChange={e => setStuAssignModal({ ...stuAssignModal, transportType: e.target.value })}>
                    <option value="BOTH">Pickup &amp; Drop</option>
                    <option value="PICKUP">Pickup Only</option>
                    <option value="DROP">Drop Only</option>
                  </select>
                </div>
                <div className="tm-field"><label>Monthly Fee Override (₹)</label><input type="number" value={stuAssignModal.monthlyFee} onChange={e => setStuAssignModal({ ...stuAssignModal, monthlyFee: e.target.value })} placeholder="Auto from stop/route" /></div>
                <div className="tm-field"><label>Fee Period</label><input value={stuAssignModal.feePeriod} onChange={e => setStuAssignModal({ ...stuAssignModal, feePeriod: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setStuAssignModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Allocating...' : 'Allocate Student'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fee Collection Modal */}
      {feeModal && (
        <div className="tm-modal-backdrop" onClick={() => setFeeModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Collect Transport Fee — {feeModal.studentName}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const ok = await runAction(
                  () => transportApi.collectFee(feeModal.transportFeeId, { paidAmount: Number(feeModal.collectAmount) }, selectedCollegeId),
                  'Transport fee collected.'
                )
                if (ok) setFeeModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field"><label>Fee Period</label><input disabled value={feeModal.feePeriod} /></div>
                <div className="tm-field"><label>Balance Due</label><input disabled value={money(feeModal.balanceAmount)} /></div>
                <div className="tm-field"><label>Amount to Collect (₹) *</label><input type="number" min="1" max={feeModal.balanceAmount} step="0.01" required value={feeModal.collectAmount} onChange={e => setFeeModal({ ...feeModal, collectAmount: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setFeeModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Collecting...' : 'Record Payment'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Trip Modal */}
      {tripModal && (
        <div className="tm-modal-backdrop" onClick={() => setTripModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Schedule Daily Trip</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const ok = await runAction(
                  () => transportApi.createTrip({
                    assignmentId: Number(tripModal.assignmentId),
                    tripType: tripModal.tripType,
                    tripDate: tripModal.tripDate,
                    startTime: tripModal.startTime || null,
                    endTime: tripModal.endTime || null,
                    status: tripModal.status || 'Scheduled',
                  }, selectedCollegeId),
                  'Trip scheduled.'
                )
                if (ok) setTripModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Vehicle Deployment *</label>
                  <select required value={tripModal.assignmentId} onChange={e => setTripModal({ ...tripModal, assignmentId: e.target.value })}>
                    <option value="">-- Select Assignment --</option>
                    {vehicleAssignments.map(a => (
                      <option key={a.assignmentId} value={a.assignmentId}>
                        {a.vehicleNumber} · {a.routeNumber} ({a.driverName})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="tm-field">
                  <label>Trip Type *</label>
                  <select value={tripModal.tripType} onChange={e => setTripModal({ ...tripModal, tripType: e.target.value })}>
                    <option value="Morning">Morning Pickup</option>
                    <option value="Evening">Evening Drop</option>
                    <option value="Special">Special</option>
                  </select>
                </div>
                <div className="tm-field"><label>Trip Date *</label><input type="date" required value={tripModal.tripDate} onChange={e => setTripModal({ ...tripModal, tripDate: e.target.value })} /></div>
                <div className="tm-field"><label>Start Time</label><input value={tripModal.startTime} onChange={e => setTripModal({ ...tripModal, startTime: e.target.value })} placeholder="07:30" /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setTripModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Schedule Trip'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Maintenance Modal */}
      {maintenanceModal && (
        <div className="tm-modal-backdrop" onClick={() => setMaintenanceModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{maintenanceModal.maintenanceId ? 'Edit Maintenance Log' : 'Log Vehicle Maintenance'}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const payload = {
                  ...maintenanceModal,
                  vehicleId: Number(maintenanceModal.vehicleId),
                  cost: Number(maintenanceModal.cost || 0),
                  nextServiceDue: maintenanceModal.nextServiceDue || null,
                }
                const ok = await runAction(
                  () => (maintenanceModal.maintenanceId
                    ? transportApi.updateMaintenance(maintenanceModal.maintenanceId, payload, selectedCollegeId)
                    : transportApi.createMaintenance(payload, selectedCollegeId)),
                  maintenanceModal.maintenanceId ? 'Maintenance log updated.' : 'Maintenance logged.'
                )
                if (ok) setMaintenanceModal(null)
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Vehicle *</label>
                  <select required value={maintenanceModal.vehicleId} onChange={e => setMaintenanceModal({ ...maintenanceModal, vehicleId: e.target.value })}>
                    <option value="">-- Select Vehicle --</option>
                    {vehicles.map(v => <option key={v.vehicleId} value={v.vehicleId}>{v.vehicleNumber}</option>)}
                  </select>
                </div>
                <div className="tm-field"><label>Service Type *</label><input required value={maintenanceModal.serviceType} onChange={e => setMaintenanceModal({ ...maintenanceModal, serviceType: e.target.value })} placeholder="Oil Change / Brake Service" /></div>
                <div className="tm-field"><label>Service Date *</label><input type="date" required value={maintenanceModal.serviceDate} onChange={e => setMaintenanceModal({ ...maintenanceModal, serviceDate: e.target.value })} /></div>
                <div className="tm-field"><label>Cost (₹)</label><input type="number" min="0" step="0.01" value={maintenanceModal.cost} onChange={e => setMaintenanceModal({ ...maintenanceModal, cost: e.target.value })} /></div>
                <div className="tm-field"><label>Vendor / Service Center</label><input value={maintenanceModal.vendorCenter || ''} onChange={e => setMaintenanceModal({ ...maintenanceModal, vendorCenter: e.target.value })} /></div>
                <div className="tm-field"><label>Next Service Due</label><input type="date" value={maintenanceModal.nextServiceDue || ''} onChange={e => setMaintenanceModal({ ...maintenanceModal, nextServiceDue: e.target.value })} /></div>
                <div className="tm-field">
                  <label>Alert Status</label>
                  <select value={maintenanceModal.isActive ? 'open' : 'closed'} onChange={e => setMaintenanceModal({ ...maintenanceModal, isActive: e.target.value === 'open' })}>
                    <option value="open">Open Alert</option>
                    <option value="closed">Closed / Completed</option>
                  </select>
                </div>
                <div className="tm-field"><label>Remarks</label><input value={maintenanceModal.remarks || ''} onChange={e => setMaintenanceModal({ ...maintenanceModal, remarks: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setMaintenanceModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Log'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Generate Period Fees Modal */}
      {generateFeesModal && (
        <div className="tm-modal-backdrop" onClick={() => { setModalError(''); setGenerateFeesModal(null) }}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Generate Transport Period Fees</h3>
            <p style={{ marginTop: '-0.25rem', color: '#64748b', fontSize: '0.88rem' }}>
              Creates pending fee bills for all active bus-pass students (automatically skips students already billed for this period).
            </p>
            {modalError && <div className="tm-banner error" style={{ marginBottom: '0.75rem' }}>{modalError}</div>}
            <form
              onSubmit={async e => {
                e.preventDefault()
                const feePeriod = String(generateFeesModal.feePeriod || '').trim()
                if (!feePeriod) {
                  setModalError('Fee Period is required.')
                  return
                }
                setSaving(true)
                setModalError('')
                setError('')
                try {
                  const res = await transportApi.generateFees(
                    {
                      feePeriod,
                      dueDate: generateFeesModal.dueDate || null,
                      routeId: generateFeesModal.routeId ? Number(generateFeesModal.routeId) : null,
                    },
                    selectedCollegeId
                  )
                  setNotice(`Generated ${res?.generatedCount ?? 0} fee bill(s) for ${feePeriod} (${res?.skippedCount ?? 0} already billed).`)
                  setGenerateFeesModal(null)
                  await loadAll()
                } catch (err) {
                  setModalError(err?.message || 'Failed to generate transport fees.')
                } finally {
                  setSaving(false)
                }
              }}
            >
              <div className="tm-form-grid">
                <div className="tm-field">
                  <label>Fee Period *</label>
                  <input
                    required
                    value={generateFeesModal.feePeriod}
                    onChange={e => setGenerateFeesModal({ ...generateFeesModal, feePeriod: e.target.value })}
                    placeholder="e.g. Jan 2027"
                  />
                </div>
                <div className="tm-field">
                  <label>Due Date</label>
                  <input
                    type="date"
                    value={generateFeesModal.dueDate || ''}
                    onChange={e => setGenerateFeesModal({ ...generateFeesModal, dueDate: e.target.value })}
                  />
                </div>
                <div className="tm-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Route Scope</label>
                  <select
                    value={generateFeesModal.routeId}
                    onChange={e => setGenerateFeesModal({ ...generateFeesModal, routeId: e.target.value })}
                  >
                    <option value="">All Active Routes</option>
                    {routes.map(r => (
                      <option key={r.routeId} value={r.routeId}>{r.routeNumber} - {r.routeName}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => { setModalError(''); setGenerateFeesModal(null) }}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Generating...' : 'Generate Bills'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Official Bus Pass Modal */}
      {busPassModal && (
        <div className="tm-modal-backdrop" onClick={() => setBusPassModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="tm-bus-pass-print" style={{ border: '2px solid #0f766e', borderRadius: '0.85rem', padding: '1.15rem', background: 'linear-gradient(135deg, #f0fdfa 0%, #ffffff 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #cbd5e1', paddingBottom: '0.65rem', marginBottom: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', color: '#0f766e', textTransform: 'uppercase' }}>Official Campus Bus Pass</div>
                  <h3 style={{ margin: '0.15rem 0 0' }}>{busPassModal.studentName}</h3>
                  <small style={{ color: '#475569' }}>
                    {busPassModal.admissionNumber || busPassModal.rollNumber || `Pass #${busPassModal.studentTransportId}`}
                    {(busPassModal.courseName || busPassModal.branchName) ? ` · ${[busPassModal.courseName, busPassModal.branchName].filter(Boolean).join(' - ')}` : ''}
                  </small>
                </div>
                <span className="tm-badge">{busPassModal.isActive ? 'ACTIVE PASS' : 'INACTIVE'}</span>
              </div>
              <div className="tm-form-grid" style={{ gap: '0.6rem', fontSize: '0.88rem' }}>
                <div><strong>Route:</strong> {busPassModal.routeNumber} — {busPassModal.routeName}</div>
                <div><strong>Pass Type:</strong> {busPassModal.transportType || 'BOTH'}</div>
                <div><strong>Pickup Stop:</strong> {busPassModal.stopName || 'Route Default'}</div>
                <div><strong>Timings:</strong> {busPassModal.pickupTime || '—'} / {busPassModal.dropTime || '—'}</div>
                <div><strong>Vehicle:</strong> {busPassModal.vehicleNumber || 'Unassigned'}</div>
                <div><strong>Monthly Fee:</strong> {money(busPassModal.monthlyFee)}</div>
                <div><strong>Driver:</strong> {busPassModal.driverName || '—'}</div>
                <div><strong>Driver Phone:</strong> {busPassModal.driverMobile || '—'}</div>
              </div>
            </div>
            <div className="tm-modal-footer no-print">
              <button type="button" className="tm-btn" onClick={() => setBusPassModal(null)}>Close</button>
              <button type="button" className="tm-btn primary" onClick={() => window.print()}><FiPrinter /> Print Bus Pass</button>
            </div>
          </div>
        </div>
      )}
    </>
  )

  return embedded ? content : <DashboardLayout>{content}</DashboardLayout>
}
