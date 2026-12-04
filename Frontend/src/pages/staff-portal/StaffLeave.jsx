import { useEffect, useState } from 'react';
import { FiPlus, FiX, FiSearch } from 'react-icons/fi';
import { facultyLeaveApi } from '../../api/apiEndpoints.js';
import './staff-leave.css';

const d = (iso) => new Date(`${iso}T12:00:00`);
const fmt = (iso) => d(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const EMPTY_FORM = { entitlement: '', from: '', to: '', reason: '' };
const options = { suppressApiFailureNotice: true };
const entitlementKey = row => JSON.stringify([row.facultyId, row.policyId, row.leaveTypeId]);

export default function StaffLeave() {
  const [requests, setRequests] = useState([]);
  const [balances, setBalances] = useState([]);
  const [entitlements, setEntitlements] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [policyError, setPolicyError] = useState('');
  const [loading, setLoading] = useState(true);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [fStatus, setFStatus] = useState('All');
  const [fYear, setFYear] = useState(String(new Date().getFullYear()));
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const [cancelId, setCancelId] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 2500); };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    Promise.all([facultyLeaveApi.getRequests({ self: true }, options), facultyLeaveApi.getBalances({ self: true }, options)])
      .then(([rows, currentBalances]) => {
        if (!active) return;
        setRequests(rows.map(row => ({ ...row, type: row.leaveTypeName || row.leaveTypeCode || "Leave",
          applied: String(row.applied || row.from).slice(0, 10), from: String(row.from).slice(0, 10),
          to: String(row.to).slice(0, 10), reason: row.reason || "", remarks: row.rejectionReason || "" })));
        setBalances(currentBalances.filter(row => row.policyId && row.leaveTypeId).map(row => ({
          ...row, type: row.leaveTypeName, total: Number(row.entitlement || 0), used: Number(row.used || 0),
          pending: Number(row.pending || 0), left: Math.max(0, Number(row.entitlement || 0) - Number(row.used || 0) - Number(row.pending || 0)),
        })));
      }).catch(error => { if (active) setLoadError(error.message || "Unable to load leave records."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!showForm) return undefined;
    let active = true;
    setPolicyLoading(true);
    setPolicyError('');
    setEntitlements([]);
    facultyLeaveApi.getBalances({ self: true, asOf: form.from || todayIso() }, options)
      .then(rows => { if (active) setEntitlements(rows.filter(row => row.policyId && row.leaveTypeId)); })
      .catch(error => { if (active) setPolicyError(error.message || "Unable to load leave policies."); })
      .finally(() => { if (active) setPolicyLoading(false); });
    return () => { active = false; };
  }, [showForm, form.from]);

  const years = [...new Set([String(new Date().getFullYear()), fYear, ...requests.map(row => row.from.slice(0, 4))])].sort().reverse();
  const visible = requests.filter(row => (fStatus === "All" || row.status === fStatus)
    && row.from.startsWith(fYear) && row.reason.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.applied.localeCompare(a.applied));

  const set = (key, value) => setForm(current => ({ ...current, [key]: value, ...(key === "from" ? { entitlement: "" } : {}) }));

  async function submit(event) {
    event.preventDefault();
    if (saving || policyLoading) return;
    const selected = entitlements.find(row => entitlementKey(row) === form.entitlement);
    const nextErrors = {};
    if (!form.from || !form.to || form.to < form.from) nextErrors.dates = "Choose a valid start and end date.";
    if (!form.reason.trim()) nextErrors.reason = "Add a short reason for your request.";
    if (!selected || selected.policyEnd && form.to > String(selected.policyEnd).slice(0, 10)) nextErrors.balance = "Choose a leave policy that covers both dates.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    try {
      await facultyLeaveApi.createOwnRequest({ facultyId: Number(selected.facultyId), policyId: selected.policyId,
        leaveTypeId: selected.leaveTypeId, fromDate: form.from, toDate: form.to, reason: form.reason.trim() });
      setFYear(form.from.slice(0, 4));
      setFStatus("All");
      setQ("");
      setShowForm(false);
      setForm(EMPTY_FORM);
      setRevision(value => value + 1);
      showToast("Leave request submitted for approval.");
    } catch (error) {
      setErrors({ form: error.message || "Unable to submit leave request." });
    } finally { setSaving(false); }
  }

  async function confirmCancel() {
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      await facultyLeaveApi.cancelOwnRequest(cancelId);
      setCancelId(null);
      setRevision(value => value + 1);
      showToast("Leave request cancelled.");
    } catch (error) {
      setErrors({ cancel: error.message || "Unable to cancel this request." });
    } finally { setSaving(false); }
  }

  const steps = (r) => {
    const final = r.status === 'Pending' ? 'Decision pending' : r.status;
    return [
      { label: 'Applied', note: fmt(r.applied), done: true },
      { label: 'Under review', note: 'Reporting officer', done: r.status !== 'Cancelled' },
      { label: final, note: r.remarks || '', done: r.status !== 'Pending' },
    ];
  };

  return (
    <div className="sl-root">
      <div className="sl-head">
        <div>
          <p className="sl-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>Leave Management</h1>
          <p className="sl-sub">Check your leave balance, apply for leave and track your requests.</p>
        </div>
      </div>

          {loadError && <div role="alert">{loadError} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
      {loading && <p role="status">Loading leave records?</p>}
      <div className="sl-grid">
            {balances.map((b) => (
              <div className="sl-card" key={entitlementKey(b)}>
                <div className="sl-bal-top"><strong>{b.type}</strong><span className="sl-left">{b.left} left</span></div>
                <div className="sl-bar" aria-hidden="true">
                  <i className="used" style={{ width: `${b.total ? (b.used / b.total) * 100 : 0}%` }} />
                  <i className="pend" style={{ width: `${b.total ? (b.pending / b.total) * 100 : 0}%` }} />
                </div>
                <p className="sl-muted">Used {b.used} · Pending {b.pending} · Total {b.total}</p>
              </div>
            ))}
          </div>

          <div className="sl-card sl-history-card">
            <div className="sl-toolbar">
              <div className="sl-history-heading">
                <h2>Leave history</h2>
                <button className="sl-primary" type="button" disabled={loading || Boolean(loadError)} onClick={() => { setErrors({}); setShowForm(true); }}><FiPlus aria-hidden="true" /> Apply Leave</button>
              </div>
              <div className="sl-filters">
                <label className="sl-search"><FiSearch aria-hidden="true" />
                  <input placeholder="Search reason" aria-label="Search reason" value={q} onChange={(e) => setQ(e.target.value)} />
                </label>
                <select aria-label="Status" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
                  {['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <select aria-label="Year" value={fYear} onChange={(e) => setFYear(e.target.value)}>
                  {years.map(year => <option key={year}>{year}</option>)}
                </select>
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="sl-empty">{loading ? "Loading leave requests?" : "No leave requests found."}</p>
            ) : (
              <div className="sl-table-wrap">
                <table className="sl-table">
                  <thead><tr><th>Applied</th><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Remarks</th><th /></tr></thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.id} onClick={() => setDetail(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setDetail(r)}>
                        <td>{fmt(r.applied)}</td><td>{r.type}</td><td>{fmt(r.from)}</td><td>{fmt(r.to)}</td><td>{r.days}</td>
                        <td><span className={`sl-chip ${r.status.toLowerCase()}`}>{r.status}</span></td>
                        <td className="sl-muted">{r.remarks || '-'}</td>
                        <td>{r.status === 'Pending' && <button className="sl-link" onClick={(e) => { e.stopPropagation(); setCancelId(r.id); }}>Cancel</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
      {showForm && (
        <div className="sl-overlay" onClick={() => setShowForm(false)}>
          <form className="sl-dialog" role="dialog" aria-modal="true" aria-label="Apply leave" onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
            <div className="sl-dlg-head"><h2>Apply Leave</h2><button type="button" aria-label="Close" onClick={() => setShowForm(false)}><FiX /></button></div>
            {errors.form && <p role="alert">{errors.form}</p>}
            <label>Leave type
              <select value={form.entitlement} disabled={policyLoading} onChange={event => set("entitlement", event.target.value)}><option value="">{policyLoading ? "Loading policies..." : "Choose leave type and policy"}</option>{entitlements.map(row => <option key={entitlementKey(row)} value={entitlementKey(row)}>{row.leaveTypeName} &middot; {row.policyName}</option>)}</select>
            </label>
            <div className="sl-two">
              <label>From
                <input type="date" min={todayIso()} value={form.from} onChange={(e) => set('from', e.target.value)} />
              </label>
              <label>To
                <input type="date" min={form.from || todayIso()} value={form.to} onChange={(e) => set('to', e.target.value)} />
              </label>
            </div>
            {errors.dates && <em role="alert">{errors.dates}</em>}
            {errors.balance && <em role="alert">{errors.balance}</em>}
            <label>Reason<textarea rows="3" value={form.reason} onChange={(e) => set('reason', e.target.value)} />{errors.reason && <em>{errors.reason}</em>}</label>
            {policyError && <p role="alert">{policyError}</p>}
            {!policyLoading && !policyError && !entitlements.length && <p>No applicable leave policy is configured for the selected start date.</p>}
            <div className="sl-actions">
              <button type="button" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="sl-primary" disabled={saving || policyLoading || !form.entitlement}>Submit request</button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="sl-overlay" onClick={() => setDetail(null)}>
          <div className="sl-dialog" role="dialog" aria-modal="true" aria-label="Leave details" onClick={(e) => e.stopPropagation()}>
            <div className="sl-dlg-head"><h2>{detail.type} leave · {detail.days} day(s)</h2><button aria-label="Close" onClick={() => setDetail(null)}><FiX /></button></div>
            <p>{fmt(detail.from)} to {fmt(detail.to)}</p>
            <p className="sl-muted">Reason: {detail.reason}</p>
            <ol className="sl-timeline">
              {steps(detail).map((s) => (
                <li key={s.label} className={s.done ? 'done' : ''}><strong>{s.label}</strong><span className="sl-muted">{s.note}</span></li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {cancelId && (
        <div className="sl-overlay" onClick={() => setCancelId(null)}>
          <div className="sl-dialog sl-small" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>Cancel this request?</h2>{errors.cancel && <p role="alert">{errors.cancel}</p>}
            <p className="sl-muted">The days will be returned to your balance.</p>
            <div className="sl-actions">
              <button onClick={() => setCancelId(null)}>Keep request</button>
              <button className="sl-danger" disabled={saving} onClick={confirmCancel}>Yes, cancel</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="sl-toast" role="status">{toast}</div>}
    </div>
  );
}
