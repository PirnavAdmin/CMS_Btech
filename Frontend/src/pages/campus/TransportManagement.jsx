import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  FiCheckCircle,
  FiCreditCard,
  FiEdit2,
  FiMapPin,
  FiNavigation,
  FiPlus,
  FiRefreshCw,
  FiSearch,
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
import './TransportManagement.css'

const TABS = [
  { id: 'overview', label: 'Overview', icon: FiNavigation },
  { id: 'routes', label: 'Routes & Stops', icon: FiMapPin },
  { id: 'vehicles', label: 'Vehicles', icon: FiTruck },
  { id: 'staff', label: 'Drivers & Attendants', icon: FiUserCheck },
  { id: 'assignments', label: 'Vehicle Assignments', icon: FiCheckCircle },
  { id: 'students', label: 'Student Pass & Fees', icon: FiUsers },
]

const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const dateInput = value => (value ? String(value).slice(0, 10) : '')
const displayDate = value => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

export default function TransportManagement() {
  const { selectedCollegeId, selectedAcademicYearId } = useAcademic()
  const [params, setParams] = useSearchParams()
  const activeTab = TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'overview'

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')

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

  // Modals
  const [routeModal, setRouteModal] = useState(null)
  const [stopModal, setStopModal] = useState(null)
  const [vehicleModal, setVehicleModal] = useState(null)
  const [syncModal, setSyncModal] = useState(null) // { role: 'driver' | 'attendant', staffId, licenseNo, licenseExpiry }
  const [driverModal, setDriverModal] = useState(null)
  const [vehAssignModal, setVehAssignModal] = useState(null)
  const [stuAssignModal, setStuAssignModal] = useState(null)
  const [feeModal, setFeeModal] = useState(null)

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
    () => studentAssignments.filter(s => !q || `${s.studentName} ${s.admissionNumber || ''} ${s.rollNumber || ''} ${s.routeName || ''} ${s.stopName || ''}`.toLowerCase().includes(q)),
    [studentAssignments, q]
  )
  const filteredFees = useMemo(
    () => fees.filter(f => !q || `${f.studentName} ${f.admissionNumber || ''} ${f.feePeriod} ${f.status}`.toLowerCase().includes(q)),
    [fees, q]
  )

  return (
    <DashboardLayout>
      <div className="tm-shell">
        <PageHeader
          title="Transport Management"
          subtitle="Manage campus bus routes, pickup points, vehicles, staff-synced drivers & attendants, student allocations, and transport fees."
          actions={
            <button type="button" className="tm-btn" onClick={loadAll} disabled={loading}>
              <FiRefreshCw /> {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          }
        />

        {error && <div className="tm-banner error">{error}</div>}
        {notice && <div className="tm-banner success">{notice}</div>}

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
                        <td>{displayDate(v.insuranceExpiry)} / {displayDate(v.fitnessExpiry)}</td>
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
                          <td>
                            <button type="button" className="tm-btn danger" onClick={() => runAction(() => transportApi.deleteStudentAssignment(s.studentTransportId, selectedCollegeId), 'Allocation removed.')}><FiTrash2 /></button>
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
      </div>

      {/* Route Modal */}
      {routeModal && (
        <div className="tm-modal-backdrop" onClick={() => setRouteModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{routeModal.routeId ? 'Edit Route' : 'Add Route'}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const payload = {
                  ...routeModal,
                  distanceKm: Number(routeModal.distanceKm || 0),
                  estimatedDurationMinutes: Number(routeModal.estimatedDurationMinutes || 30),
                  defaultMonthlyFee: Number(routeModal.defaultMonthlyFee || 0),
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
                <div className="tm-field"><label>Route Number *</label><input required value={routeModal.routeNumber} onChange={e => setRouteModal({ ...routeModal, routeNumber: e.target.value })} /></div>
                <div className="tm-field"><label>Route Name *</label><input required value={routeModal.routeName} onChange={e => setRouteModal({ ...routeModal, routeName: e.target.value })} /></div>
                <div className="tm-field"><label>Start Location *</label><input required value={routeModal.startLocation} onChange={e => setRouteModal({ ...routeModal, startLocation: e.target.value })} /></div>
                <div className="tm-field"><label>End Location *</label><input required value={routeModal.endLocation} onChange={e => setRouteModal({ ...routeModal, endLocation: e.target.value })} /></div>
                <div className="tm-field"><label>Distance (km)</label><input type="number" step="0.1" value={routeModal.distanceKm} onChange={e => setRouteModal({ ...routeModal, distanceKm: e.target.value })} /></div>
                <div className="tm-field"><label>Default Monthly Fee (₹)</label><input type="number" step="1" value={routeModal.defaultMonthlyFee} onChange={e => setRouteModal({ ...routeModal, defaultMonthlyFee: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setRouteModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Route'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pickup Point Modal */}
      {stopModal && (
        <div className="tm-modal-backdrop" onClick={() => setStopModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{stopModal.pickupPointId ? 'Edit Pickup Stop' : 'Add Pickup Stop'}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const payload = {
                  ...stopModal,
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
                <div className="tm-field"><label>Stop Name *</label><input required value={stopModal.stopName} onChange={e => setStopModal({ ...stopModal, stopName: e.target.value })} /></div>
                <div className="tm-field"><label>Stop Order *</label><input type="number" min="1" required value={stopModal.stopOrder} onChange={e => setStopModal({ ...stopModal, stopOrder: e.target.value })} /></div>
                <div className="tm-field"><label>Pickup Time</label><input value={stopModal.pickupTime || ''} onChange={e => setStopModal({ ...stopModal, pickupTime: e.target.value })} placeholder="07:30 AM" /></div>
                <div className="tm-field"><label>Drop Time</label><input value={stopModal.dropTime || ''} onChange={e => setStopModal({ ...stopModal, dropTime: e.target.value })} placeholder="05:00 PM" /></div>
                <div className="tm-field"><label>Monthly Fee Override (₹)</label><input type="number" value={stopModal.monthlyFee ?? ''} onChange={e => setStopModal({ ...stopModal, monthlyFee: e.target.value })} placeholder="Leave blank for route default" /></div>
                <div className="tm-field"><label>Address / Landmark</label><input value={stopModal.stopAddress || ''} onChange={e => setStopModal({ ...stopModal, stopAddress: e.target.value })} /></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setStopModal(null)}>Cancel</button>
                <button type="submit" className="tm-btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save Stop'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vehicle Modal */}
      {vehicleModal && (
        <div className="tm-modal-backdrop" onClick={() => setVehicleModal(null)}>
          <div className="tm-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{vehicleModal.vehicleId ? 'Edit Vehicle' : 'Add Vehicle'}</h3>
            <form
              onSubmit={async e => {
                e.preventDefault()
                const payload = {
                  ...vehicleModal,
                  capacity: Number(vehicleModal.capacity || 40),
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
                <div className="tm-field"><label>Vehicle Number *</label><input required value={vehicleModal.vehicleNumber} onChange={e => setVehicleModal({ ...vehicleModal, vehicleNumber: e.target.value })} placeholder="AP02TB1234" /></div>
                <div className="tm-field"><label>Vehicle Name</label><input value={vehicleModal.vehicleName || ''} onChange={e => setVehicleModal({ ...vehicleModal, vehicleName: e.target.value })} placeholder="Ashok Leyland Bus 01" /></div>
                <div className="tm-field">
                  <label>Type</label>
                  <select value={vehicleModal.vehicleType} onChange={e => setVehicleModal({ ...vehicleModal, vehicleType: e.target.value })}>
                    <option value="Bus">Bus</option>
                    <option value="MiniBus">MiniBus</option>
                    <option value="Van">Van</option>
                    <option value="Cab">Cab</option>
                  </select>
                </div>
                <div className="tm-field"><label>Seating Capacity *</label><input type="number" min="1" required value={vehicleModal.capacity} onChange={e => setVehicleModal({ ...vehicleModal, capacity: e.target.value })} /></div>
                <div className="tm-field"><label>GPS Device ID</label><input value={vehicleModal.gpsDeviceId || ''} onChange={e => setVehicleModal({ ...vehicleModal, gpsDeviceId: e.target.value })} /></div>
                <div className="tm-field"><label>Insurance Expiry</label><input type="date" value={vehicleModal.insuranceExpiry || ''} onChange={e => setVehicleModal({ ...vehicleModal, insuranceExpiry: e.target.value })} /></div>
                <div className="tm-field"><label>Fitness Expiry</label><input type="date" value={vehicleModal.fitnessExpiry || ''} onChange={e => setVehicleModal({ ...vehicleModal, fitnessExpiry: e.target.value })} /></div>
                <div className="tm-field"><label>AC Coach?</label><select value={vehicleModal.isAc ? 'yes' : 'no'} onChange={e => setVehicleModal({ ...vehicleModal, isAc: e.target.value === 'yes' })}><option value="no">Non-AC</option><option value="yes">AC</option></select></div>
              </div>
              <div className="tm-modal-footer">
                <button type="button" className="tm-btn" onClick={() => setVehicleModal(null)}>Cancel</button>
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
    </DashboardLayout>
  )
}
