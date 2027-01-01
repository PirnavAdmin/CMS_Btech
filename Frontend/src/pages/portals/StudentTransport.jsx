import { useEffect, useState } from 'react'
import { FiBell, FiClock, FiCreditCard, FiMapPin, FiPhone, FiPrinter, FiTruck, FiUser } from 'react-icons/fi'
import { transportApi } from '../../api/apiEndpoints'
import { getUserCollegeId } from '../../auth/auth'
import { openStreetMapEmbedUrl, subscribeTransportHub } from '../../utils/transportRealtime'
import EmptyState from '../../components/EmptyState'
import '../campus/TransportManagement.css'

const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function StudentTransport() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    transportApi.getStudentDetails()
      .then(res => { if (active) setData(res) })
      .catch(err => { if (active) setError(err?.message || 'Unable to load transport details.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const collegeId = getUserCollegeId()
    return subscribeTransportHub({
      collegeId,
      onLocation: ping => {
        setData(prev => {
          if (!prev?.assignment || prev.assignment.vehicleNumber !== ping.vehicleNumber) return prev
          return { ...prev, latestGps: ping }
        })
      },
      onNotification: notif => {
        setData(prev => (prev ? { ...prev, notifications: [notif, ...(prev.notifications || [])].slice(0, 15) } : prev))
      },
    })
  }, [])

  if (loading) {
    return <div className="tm-card">Loading your transport pass and fee details...</div>
  }

  if (error) {
    return <div className="tm-banner error">{error}</div>
  }

  if (!data?.hasTransport || !data?.assignment) {
    return (
      <div className="tm-card">
        <EmptyState
          title="No Transport Pass Assigned"
          description="You are not currently enrolled in college bus transport. Contact the Transport Office to request a bus pass."
        />
      </div>
    )
  }

  const a = data.assignment
  const fees = data.fees || []

  return (
    <div className="tm-shell">
      <div className="tm-card tm-bus-pass-print" style={{ border: '1.5px solid #0f766e', background: 'linear-gradient(135deg, #f0fdfa 0%, #ffffff 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.08em', color: '#0f766e', textTransform: 'uppercase' }}>Official Campus Bus Pass</div>
          <h3 style={{ margin: '0.15rem 0 0' }}>
            {a.studentName || 'Student'}
            {a.admissionNumber ? ` (${a.admissionNumber})` : ''} · {a.routeNumber} ({a.routeName})
          </h3>
          <small style={{ color: '#475569' }}>
            {(a.courseName || a.branchName) ? `${[a.courseName, a.branchName].filter(Boolean).join(' - ')} · ` : ''}
            Stop: {a.stopName || 'Route Default'} · Type: {a.transportType || 'BOTH'} · Vehicle: {a.vehicleNumber || 'Unassigned'} · Driver: {a.driverName || '—'}
          </small>
        </div>
        <button type="button" className="tm-btn primary no-print" onClick={() => window.print()}>
          <FiPrinter /> Print Bus Pass
        </button>
      </div>

      <div className="tm-kpi-grid">
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiMapPin /> Route</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem' }}>{a.routeNumber} — {a.routeName}</span>
          <small style={{ color: '#64748b' }}>Stop: {a.stopName || 'Route Default'}</small>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiClock /> Timings</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem' }}>{a.pickupTime || '—'} / {a.dropTime || '—'}</span>
          <small style={{ color: '#64748b' }}>Mode: {a.transportType}</small>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiTruck /> Vehicle &amp; Driver</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem' }}>{a.vehicleNumber || 'Pending'}</span>
          <small style={{ color: '#64748b' }}>
            <FiUser style={{ verticalAlign: 'middle' }} /> {a.driverName || '—'}
            {a.driverMobile ? ` · ` : ''}
            {a.driverMobile ? <><FiPhone style={{ verticalAlign: 'middle' }} /> {a.driverMobile}</> : ''}
          </small>
        </div>
        <div className="tm-kpi-card">
          <span className="tm-kpi-label"><FiCreditCard /> Fee Balance</span>
          <span className="tm-kpi-value" style={{ fontSize: '1.15rem', color: data.dueFee > 0 ? '#b45309' : '#047857' }}>
            {money(data.dueFee)}
          </span>
          <small style={{ color: '#64748b' }}>Paid {money(data.paidFee)} of {money(data.totalFee)}</small>
        </div>
      </div>

      <div className="tm-card">
        <h3 style={{ margin: 0 }}>Transport Fee History</h3>
        {fees.length === 0 ? (
          <EmptyState title="No transport fee bills" description="Your monthly fee bills will appear here once generated." />
        ) : (
          <div className="tm-table-wrap">
            <table className="tm-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Amount</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Due Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {fees.map(f => (
                  <tr key={f.transportFeeId}>
                    <td><strong>{f.feePeriod}</strong></td>
                    <td>{money(f.amount)}</td>
                    <td>{money(f.paidAmount)}</td>
                    <td>{money(f.balanceAmount)}</td>
                    <td>{f.dueDate ? new Date(f.dueDate).toLocaleDateString('en-IN') : '—'}</td>
                    <td><span className={`tm-badge ${f.status === 'Paid' ? '' : 'warn'}`}>{f.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="tm-split">
        <div className="tm-card">
          <h3 style={{ margin: 0 }}><FiMapPin /> Live Bus Location</h3>
          {!data.latestGps ? (
            <EmptyState title="Live GPS not active yet" description="When your driver shares live GPS during a trip, your bus location will appear on the map here." />
          ) : (
            <>
              <small style={{ color: '#475569' }}>
                {data.latestGps.vehicleNumber} · {data.latestGps.locationLabel || 'On Route'} · {data.latestGps.speedKmh} km/h
              </small>
              <iframe
                title="Student Live Bus Map"
                src={openStreetMapEmbedUrl(data.latestGps.latitude, data.latestGps.longitude)}
                style={{ width: '100%', height: '240px', border: '1px solid #e2e8f0', borderRadius: '0.65rem' }}
              />
            </>
          )}
        </div>

        <div className="tm-card">
          <h3 style={{ margin: 0 }}><FiBell /> Live Bus Alerts</h3>
          {!(data.notifications || []).length ? (
            <EmptyState title="No bus alerts yet" description="Trip start/completion and boarding notifications will appear here in real time." />
          ) : (
            <div className="tm-table-wrap">
              <table className="tm-table">
                <thead>
                  <tr>
                    <th>Alert</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.notifications || []).map((n, idx) => (
                    <tr key={n.notificationId || idx}>
                      <td><span className="tm-badge">{n.title}</span></td>
                      <td>{n.message}</td>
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
