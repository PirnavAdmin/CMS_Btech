import { useEffect, useMemo, useState } from 'react';
import { FiPlus, FiX, FiSearch } from 'react-icons/fi';
import { facultyLeaveApi } from '../../api/apiEndpoints.js';
import PaginatedTable from '../../components/PaginatedTable.jsx';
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

// Keep this calculation aligned with FacultyLeaveController.CalculateLeaveDays.
function calculateLeaveDays(from, to) {
  if (!from || !to || to < from) return 0;
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  let days = 0;
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    if (date.getDay() === 0) continue;
    const saturdayOfMonth = Math.floor((date.getDate() - 1) / 7) + 1;
    if (date.getDay() === 6 && (saturdayOfMonth === 2 || saturdayOfMonth === 4)) continue;
    days += 1;
  }
  return days;
}

function validateLeaveForm(form, entitlements, today = todayIso(), requests = []) {
  const selected = entitlements.find(row => entitlementKey(row) === form.entitlement);
  const errors = {};
  if (!selected) errors.entitlement = 'Choose a leave type and policy.';
  if (!form.from || !form.to || form.from < today || form.to < form.from) {
    errors.dates = 'Choose valid start and end dates. The start date cannot be in the past.';
  }
  if (form.from && form.to && form.to >= form.from) {
    const calendarDays = Math.floor((new Date(`${form.to}T12:00:00`) - new Date(`${form.from}T12:00:00`)) / 86400000) + 1;
    if (calendarDays > 367) errors.dates = 'Leave requests cannot exceed 367 calendar days.';
    const overlaps = requests.some(request => ['pending', 'approved'].includes(String(request.status || '').toLowerCase())
      && form.from <= request.to && form.to >= request.from);
    if (overlaps) errors.overlap = 'These dates overlap an existing pending or approved leave request.';
  }
  if (!form.reason.trim()) errors.reason = 'Add a short reason for your request.';

  if (selected) {
    if (!(Number(selected.facultyId) > 0)) errors.entitlement = 'Your staff profile is not linked to a leave account.';
    const policyEnd = selected.policyEnd ? String(selected.policyEnd).slice(0, 10) : '';
    if (policyEnd && form.to > policyEnd) errors.balance = 'Choose a leave policy that covers both dates.';

    const entitlement = Number(selected.entitlement);
    if (Number.isFinite(entitlement) && form.from && form.to && form.to >= form.from) {
      const requestedDays = calculateLeaveDays(form.from, form.to);
      const availableDays = Math.max(0, entitlement - Number(selected.used || 0) - Number(selected.pending || 0));
      if (Number.isFinite(requestedDays) && requestedDays > availableDays) {
        errors.balance = `This request is ${requestedDays} day(s), but only ${availableDays} remain for this leave type.`;
      }
    }
  }

  return { selected, errors };
}

export default function StaffLeave({ embedded = false, onSummary }) {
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
  const [selectedBalanceKey, setSelectedBalanceKey] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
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
    const selectedIsAvailable = balances.some(row => entitlementKey(row) === selectedBalanceKey && row.left > 0);
    if (selectedIsAvailable) return;
    // Start with the first available leave type so Apply Leave is ready after
    // balances load; staff can still choose another type from the table.
    const firstAvailable = balances.find(row => row.left > 0);
    setSelectedBalanceKey(firstAvailable ? entitlementKey(firstAvailable) : '');
  }, [balances, selectedBalanceKey]);

  useEffect(() => {
    if (!showForm) return undefined;
    let active = true;
    setPolicyLoading(true);
    setPolicyError('');
    setEntitlements([]);
    facultyLeaveApi.getBalances({ self: true, asOf: form.from || todayIso() }, options)
      .then(rows => {
        if (!active) return;
        const available = rows.filter(row => row.policyId && row.leaveTypeId);
        setEntitlements(available);
        setForm(current => current.entitlement && !available.some(row => entitlementKey(row) === current.entitlement)
          ? { ...current, entitlement: '' }
          : current);
      })
      .catch(error => { if (active) setPolicyError(error.message || "Unable to load leave policies."); })
      .finally(() => { if (active) setPolicyLoading(false); });
    return () => { active = false; };
  }, [showForm, form.from]);

  const years = [...new Set([String(new Date().getFullYear()), fYear, ...requests.map(row => row.from.slice(0, 4))])].sort().reverse();
  const visible = requests.filter(row => (fStatus === "All" || row.status === fStatus)
    && row.from.startsWith(fYear) && row.reason.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.applied.localeCompare(a.applied));
  const leaveSummary = useMemo(() => balances.reduce((summary, row) => ({
    total: summary.total + row.total,
    used: summary.used + row.used,
    pending: summary.pending + row.pending,
    available: summary.available + row.left,
  }), { total: 0, used: 0, pending: 0, available: 0 }), [balances]);
  useEffect(() => {
    if (!onSummary) return;
    onSummary(loading || loadError ? null : { ...leaveSummary, requests: requests.length });
  }, [leaveSummary, loadError, loading, onSummary, requests.length]);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const selectedBalance = balances.find(row => entitlementKey(row) === selectedBalanceKey && row.left > 0) || null;
  const openApplication = () => {
    if (!selectedBalance || loading || loadError) return;
    setErrors({});
    setTouched({});
    setForm({ ...EMPTY_FORM, entitlement: selectedBalanceKey });
    setShowForm(true);
  };
  const { errors: validationErrors } = validateLeaveForm(form, entitlements, todayIso(), requests);
  const showValidationError = key => touched[key] ? validationErrors[key] : '';
  const showDateValidationError = touched.from || touched.to ? validationErrors.dates : '';
  const canSubmit = !saving && !policyLoading && Object.keys(validationErrors).length === 0;

  async function submit(event) {
    event.preventDefault();
    if (saving || policyLoading) return;
    setTouched({ entitlement: true, from: true, to: true, reason: true });
    setErrors({});
    const { selected, errors: nextErrors } = validateLeaveForm(form, entitlements, todayIso(), requests);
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
    <div className={`sl-root${embedded ? ' sl-root--embedded' : ''}`}>
      {!embedded && <div className="sl-head">
        <div className="sl-heading-copy">
          <p className="sl-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>Leave Management</h1>
          <p className="sl-sub">View leave balances and apply for leave.</p>
        </div>
        <div className="sl-head-actions">
          {selectedBalance && <span className="sl-selected-leave" aria-live="polite">Selected: {selectedBalance.type}</span>}
          <button className="sl-primary sl-apply-button" type="button" disabled={loading || Boolean(loadError) || !selectedBalance} onClick={openApplication}><FiPlus aria-hidden="true" /> Apply Leave</button>
        </div>
      </div>}

      {loadError && <div className="sl-alert" role="alert"><span>{loadError}</span><button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
      {loading && <p className="sl-loading" role="status">Loading leave records…</p>}
      <section className="sl-balance-container" aria-labelledby="sl-balance-title">
        <div className="sl-section-heading"><div><h2 id="sl-balance-title">Leave Balance</h2><p>Available days reflect approved and pending requests.</p></div><span>{balances.length} leave types</span></div>
        {!embedded && <div className="sl-summary-grid" aria-label="Leave balance summary">
          {[['Total leave', leaveSummary.total, 'total'], ['Used leave', leaveSummary.used, 'used'],
            ['Pending leave', leaveSummary.pending, 'pending'], ['Available leave', leaveSummary.available, 'available']]
            .map(([label, value, tone]) => <article className={`sl-summary-card sl-summary-card--${tone}`} key={label}>
              <span>{label}</span><strong>{loading || loadError ? '—' : value}</strong>
            </article>)}
        </div>}
        <PaginatedTable className="sl-balance-table-wrap">
          <table className="sl-balance-table">
            <thead><tr><th scope="col">Select</th><th scope="col">Leave Type</th><th scope="col">Used</th><th scope="col">Pending</th><th scope="col">Total</th><th scope="col">Available</th></tr></thead>
            <tbody>
              {balances.map((b) => {
                const key = entitlementKey(b);
                const unavailable = b.left <= 0;
                return <tr key={key} className={`${selectedBalanceKey === key ? 'is-selected' : ''} ${unavailable ? 'is-unavailable' : ''}`} onClick={() => !unavailable && setSelectedBalanceKey(key)}>
                  <td><input type="radio" name="leave-balance" aria-label={`Select ${b.type}`} checked={selectedBalanceKey === key} disabled={unavailable} onChange={() => setSelectedBalanceKey(key)} /></td>
                  <th scope="row" className="sl-balance-type">{b.type}</th><td>{b.used}</td><td>{b.pending}</td><td>{b.total}</td>
                  <td><span className={`sl-available-badge ${unavailable ? 'is-zero' : 'is-available'}`}>{b.left}</span></td>
                </tr>;
              })}
              {!loading && !loadError && balances.length === 0 && <tr data-pagination-empty="true" className="sl-balance-empty-row"><td colSpan="6" className="sl-balance-empty">No leave balances are available for your account.</td></tr>}
            </tbody>
          </table>
        </PaginatedTable>
      </section>

          <div className="sl-card sl-history-card">
            <div className="sl-toolbar">
              <div className="sl-history-heading">
                <div className="sl-history-title">
                  <h2>Leave History</h2>
                  <span className="sl-request-count">{visible.length} requests match the selected filters</span>
                </div>
                {embedded && <div className="sl-history-actions">
                  {selectedBalance && <span className="sl-selected-leave" aria-live="polite">Selected: {selectedBalance.type}</span>}
                  <button className="sl-primary sl-apply-button" type="button" disabled={loading || Boolean(loadError) || !selectedBalance} onClick={openApplication}><FiPlus aria-hidden="true" /> Apply Leave</button>
                </div>}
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
              <p className="sl-empty">{loading ? "Loading leave requests…" : "No leave requests found."}</p>
            ) : (
              <PaginatedTable className="sl-table-wrap" resetKey={`${q}|${fStatus}|${fYear}`}>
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
              </PaginatedTable>
            )}
          </div>
      {showForm && (
        <div className="sl-overlay" onClick={() => setShowForm(false)}>
          <form className="sl-dialog" role="dialog" aria-modal="true" aria-label="Apply leave" onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
            <div className="sl-dlg-head"><h2>Apply Leave</h2><button type="button" aria-label="Close" onClick={() => setShowForm(false)}><FiX /></button></div>
            {errors.form && <p role="alert">{errors.form}</p>}
            <label>Leave type
              <select value={form.entitlement} disabled={policyLoading} onBlur={() => setTouched(value => ({ ...value, entitlement: true }))} onChange={event => { set("entitlement", event.target.value); setTouched(value => ({ ...value, entitlement: true })); }}><option value="">{policyLoading ? "Loading policies..." : "Choose leave type and policy"}</option>{entitlements.map(row => <option key={entitlementKey(row)} value={entitlementKey(row)}>{row.leaveTypeName} &middot; {row.policyName}</option>)}</select>
            </label>
            {showValidationError('entitlement') && <em role="alert">{showValidationError('entitlement')}</em>}
            <div className="sl-two">
              <label>From
                <input type="date" min={todayIso()} value={form.from} onBlur={() => setTouched(value => ({ ...value, from: true }))} onChange={(e) => set('from', e.target.value)} />
              </label>
              <label>To
                <input type="date" min={form.from || todayIso()} value={form.to} onBlur={() => setTouched(value => ({ ...value, to: true }))} onChange={(e) => set('to', e.target.value)} />
              </label>
            </div>
            {showDateValidationError && <em role="alert">{showDateValidationError}</em>}
            {(touched.from || touched.to) && validationErrors.overlap && <em role="alert">{validationErrors.overlap}</em>}
            {validationErrors.balance && (touched.entitlement || touched.from || touched.to) && <em role="alert">{validationErrors.balance}</em>}
            {form.from && form.to && form.to >= form.from && <p className="sl-days" aria-live="polite">Requested duration: {calculateLeaveDays(form.from, form.to)} working leave day(s)</p>}
            <label>Reason<textarea rows="3" value={form.reason} onBlur={() => setTouched(value => ({ ...value, reason: true }))} onChange={(e) => set('reason', e.target.value)} />{showValidationError('reason') && <em role="alert">{showValidationError('reason')}</em>}</label>
            {policyError && <p role="alert">{policyError}</p>}
            {!policyLoading && !policyError && !entitlements.length && <p>No applicable leave policy is configured for the selected start date.</p>}
            <div className="sl-actions">
              <button type="button" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="sl-primary" disabled={!canSubmit}>Submit request</button>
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
