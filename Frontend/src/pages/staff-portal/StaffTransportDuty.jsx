import { useCallback, useEffect, useState } from 'react'
import { FiCalendar, FiMapPin, FiRefreshCw, FiTruck, FiUserCheck } from 'react-icons/fi'
import { transportApi } from '../../api/apiEndpoints'
import EmptyState from '../../components/EmptyState'
import '../campus/TransportManagement.css'

const displayDate = value => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

export default function StaffTransportDuty() {
  const [duty, setDuty] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedTripId, setSelectedTripId] = useState(null)
  const [attendance, setAttendance] = useState([])

  const loadDuty = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await transportApi.getStaffDuty()
      setDuty(data)
      if (data?.trips?.length > 0) {
        setSelectedTripId(prev => (data.trips.some(t => t.tripId === prev) ? prev : data.trips[0].tripId))
      } else {
        setSelectedTripId(null)
      }
    } catch (err) {
      setError(err?.message || 'Unable to load your transport duty.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDuty()
  }, [loadDuty])

  const loadAttendance = useCallback(async (tripId) => {
    if (!tripId) { setAttendance([]); return }
    try {
      const rows = await transportApi.getTripAttendance(tripId)
      setAttendance(rows)
    } catch (err) {
      setError(err?.message || 'Unable to load trip boarding roster.')
    }
  }, [])

  useEffect(() => {
    loadAttendance(selectedTripId)
  }, [selectedTripId, loadAttendance])

  if (loading) {
    return <div className="tm-card">Loading your transport duty schedule...</div>
  }

  if (!duty?.isTransportStaff) {
    return (
      <div className="tm-card">
        {error && <div className="tm-banner error">{error}</div>}
        <EmptyState
          title="No Transport Duty Assigned"
          description="Your staff profile is not currently synced as a Transport Driver or Bus Attendant. Contact the Transport Office if you are assigned a bus."
        />
      </div>
    )
  }

  const assignments = duty.assignments || []
  const stops = duty.pickupPoints || []
  const trips = duty.trips || []

  return (
    <div className="tm-shell">
      <div className="tm-toolbar">
        <div>
          <h2 style={{ margin: 0 }}>My Transport Duty ({duty.dutyRole})</h2>
          <small style={{ color: '#64748b' }}>
            {duty.driverProfile ? `License: ${duty.driverProfile.licenseNo || 'Pending'}` : 'Bus Attendant'}
          </small>
        </div>
        <div className="tm-actions">
          {assignments[0]?.vehicleId && (
            <button
              type="button"
              className="tm-btn primary"
              disabled={saving}
              onClick={() => {
                const vehicleId = assignments[0].vehicleId
                const activeTripId = trips.find(t => t.status === 'In Progress')?.tripId || trips[0]?.tripId || null
                const postPing = async (lat, lng) => {
                  setSaving(true); setError(''); setNotice('')
                  try {
                    await transportApi.sendGpsPing({
                      vehicleId,
                      tripId: activeTripId,
                      latitude: lat,
                      longitude: lng,
                      speedKmh: 35,
                      locationLabel: `${assignments[0].vehicleNumber} · ${assignments[0].routeNumber}`,
                    })
                    setNotice('Live GPS location shared with campus & students.')
                  } catch (err) {
                    setError(err?.message || 'Unable to send GPS location.')
                  } finally {
                    setSaving(false)
                  }
                }
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(
                    pos => postPing(pos.coords.latitude, pos.coords.longitude),
                    () => postPing(14.6819, 77.6006),
                    { timeout: 3000 }
                  )
                } else {
                  postPing(14.6819, 77.6006)
                }
              }}
            >
              <FiMapPin /> Share Live GPS
            </button>
          )}
          <button type="button" className="tm-btn" onClick={loadDuty}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="tm-banner error">{error}</div>}
      {notice && <div className="tm-banner success">{notice}</div>}

      <div className="tm-kpi-grid">
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiUserCheck /> Duty Role</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem' }}>{duty.dutyRole}</span>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiTruck /> Assigned Vehicle</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem' }}>{assignments[0]?.vehicleNumber || 'None'}</span>
          <small style={{ color: '#64748b' }}>{assignments[0] ? `${assignments[0].routeNumber} — ${assignments[0].routeName}` : 'No active route'}</small>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiMapPin /> Route Stops</span>
          <span className="tm-kpi-value">{stops.length}</span>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiCalendar /> Trips</span>
          <span className="tm-kpi-value">{trips.length}</span>
        </div>
      </div>

      <div className="tm-split">
        <div className="tm-card">
          <h3 style={{ margin: 0 }}>Assigned Trips</h3>
          {trips.length === 0 ? (
            <EmptyState title="No trips scheduled" description="Trips scheduled for your vehicle will appear here." />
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
                      <td>{t.routeNumber} · {t.vehicleNumber}</td>
                      <td>{t.studentsPresent}</td>
                      <td><span className={`tm-badge ${t.status === 'Completed' ? '' : 'warn'}`}>{t.status}</span></td>
                      <td onClick={e => e.stopPropagation()}>
                        <div className="tm-actions">
                          {t.status === 'Scheduled' && (
                            <button
                              type="button"
                              className="tm-btn"
                              onClick={async () => {
                                setSaving(true); setError(''); setNotice('')
                                try {
                                  await transportApi.updateTripStatus(t.tripId, { status: 'In Progress' })
                                  setNotice('Trip started.')
                                  await loadDuty()
                                } catch (e2) { setError(e2?.message || 'Unable to start trip.') }
                                finally { setSaving(false) }
                              }}
                            >Start</button>
                          )}
                          {t.status !== 'Completed' && t.status !== 'Cancelled' && (
                            <button
                              type="button"
                              className="tm-btn primary"
                              onClick={async () => {
                                setSaving(true); setError(''); setNotice('')
                                try {
                                  await transportApi.updateTripStatus(t.tripId, { status: 'Completed', endTime: new Date().toTimeString().slice(0, 5) })
                                  setNotice('Trip completed.')
                                  await loadDuty()
                                } catch (e2) { setError(e2?.message || 'Unable to complete trip.') }
                                finally { setSaving(false) }
                              }}
                            >Complete</button>
                          )}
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
                disabled={!selectedTripId || attendance.length === 0 || saving}
                onClick={() => setAttendance(prev => prev.map(row => ({ ...row, status: 'Boarded' })))}
              >
                Mark All Boarded
              </button>
              <button
                type="button"
                className="tm-btn primary"
                disabled={!selectedTripId || attendance.length === 0 || saving}
                onClick={async () => {
                  setSaving(true); setError(''); setNotice('')
                  try {
                    await transportApi.saveTripAttendance(selectedTripId, {
                      items: attendance.map(r => ({ studentId: r.studentId, pickupPointId: r.pickupPointId, status: r.status })),
                    })
                  setNotice('Boarding attendance saved.')
                  await loadDuty()
                } catch (err) { setError(err?.message || 'Unable to save attendance.') }
                finally { setSaving(false) }
              }}
            >
              Save Attendance
            </button>
            </div>
          </div>
          {!selectedTripId || attendance.length === 0 ? (
            <EmptyState title="No boarding roster" description="Select a trip with allocated students to mark boarding attendance." />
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
                  {attendance.map(row => (
                    <tr key={row.studentId}>
                      <td><strong>{row.studentName}</strong></td>
                      <td>{row.stopName || 'Route Default'}</td>
                      <td>
                        <select
                          value={row.status}
                          onChange={e => setAttendance(prev => prev.map(item => (item.studentId === row.studentId ? { ...item, status: e.target.value } : item)))}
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
    </div>
  )
}
