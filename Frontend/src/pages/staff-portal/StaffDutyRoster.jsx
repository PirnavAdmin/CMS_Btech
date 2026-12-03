
import { useEffect, useMemo, useState } from 'react';
import {
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiMapPin,
  FiUser,
  FiGrid,
  FiList,
} from 'react-icons/fi';
import { staffDutyRosterApi } from '../../api/apiEndpoints';
import './staff-duty-roster.css';

// ---------- date helpers ----------
const pad = (n) => String(n).padStart(2, '0');

const toIso = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const TODAY = toIso(new Date());

const parse = (iso) => new Date(`${iso}T12:00:00`);

const addDays = (iso, n) => {
  const date = parse(iso);
  date.setDate(date.getDate() + n);
  return toIso(date);
};

const mondayOf = (iso) =>
  addDays(iso, -((parse(iso).getDay() + 6) % 7));

const shortDate = (iso) =>
  parse(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });

const weekday = (iso) =>
  parse(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
  });

const t12 = (time) => {
  if (!time) return '--:--';

  const [hour, minute] = String(time).slice(0, 5).split(':').map(Number);

  return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
};

const range = (start, end) => `${t12(start)} – ${t12(end)}`;

const mins = (start, end) => {
  if (!start || !end) return 0;

  const [startHour, startMinute] = String(start).slice(0, 5).split(':').map(Number);
  const [endHour, endMinute] = String(end).slice(0, 5).split(':').map(Number);

  return (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
};

const displayStatus = (status) => {
  if (!status) return 'Scheduled';

  return String(status)
    .toLowerCase()
    .split(/[_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

// ---------- backend response mapping ----------
const mapDuty = (duty, date) => ({
  id: duty.dutyAssignmentId,
  date,
  title: duty.dutyTitle || 'Untitled duty',
  start: duty.startTime ? String(duty.startTime).slice(0, 5) : '',
  end: duty.endTime ? String(duty.endTime).slice(0, 5) : '',
  location: duty.location || 'Location not specified',
  incharge: duty.inChargeName || 'Not specified',
  status: displayStatus(duty.status),
  dutyType: duty.dutyTypeName || '',
  shift: duty.shiftName || '',
  department: duty.departmentName || '',
});

export default function StaffDutyRoster() {
  const [layout, setLayout] = useState('grid');
  const [weekStart, setWeekStart] = useState(mondayOf(TODAY));
  const [detail, setDetail] = useState(null);

  const [rosterByDate, setRosterByDate] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Build the seven dates in the selected week.
  const dates = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart]
  );

  // Fetch one day's roster for each date.
  useEffect(() => {
    let active = true;

    const loadWeeklyRoster = async () => {
      setLoading(true);
      setError('');
      setRosterByDate({});
      setDetail(null);

      try {
        const results = await Promise.all(
          dates.map(async (date) => {
            const response = await staffDutyRosterApi.getDailyRoster({
              Date: date,
            });

            if (response?.success === false) {
              throw new Error(response.message || `Could not load duties for ${date}`);
            }

            const duties = response?.data?.duties;

            if (!Array.isArray(duties)) {
              throw new Error(`Unexpected roster response for ${date}`);
            }

            return {
              date,
              duties: duties.map((duty) => mapDuty(duty, date)),
            };
          })
        );

        if (active) {
          const updatedRoster = {};

          results.forEach(({ date, duties }) => {
            updatedRoster[date] = duties;
          });

          setRosterByDate(updatedRoster);
        }
      } catch (err) {
        if (active) {
          setError(
            err?.message || 'Unable to load the duty roster. Please try again.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadWeeklyRoster();

    return () => {
      active = false;
    };
  }, [dates]);

  // Prepare the weekly display.
  const days = useMemo(
    () =>
      dates.map((iso) => ({
        iso,
        duties: rosterByDate[iso] || [],
      })),
    [dates, rosterByDate]
  );

  const all = days.flatMap((day) => day.duties);

  const hours = (
    all.reduce((total, duty) => total + mins(duty.start, duty.end), 0) / 60
  ).toFixed(1);

  const daysWithDuties = days.filter((day) => day.duties.length > 0).length;

  const weekEnd = addDays(weekStart, 6);

  const weekLabel =
    `${shortDate(weekStart)} – ${shortDate(weekEnd)} ${parse(weekEnd).getFullYear()}`;

  const isThisWeek = weekStart === mondayOf(TODAY);

  return (
    <div className="dr-root">
      <div className="dr-head">
        <div>
          <p className="dr-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
          <h1>Duty Roster</h1>
          <p className="dr-sub">
            See your weekly shifts and assigned duties.
          </p>
        </div>
      </div>

      <div className="dr-toolbar">
        <div className="dr-week">
          <button
            aria-label="Previous week"
            onClick={() => setWeekStart(addDays(weekStart, -7))}
          >
            <FiChevronLeft />
          </button>

          <strong>{weekLabel}</strong>

          <button
            aria-label="Next week"
            onClick={() => setWeekStart(addDays(weekStart, 7))}
          >
            <FiChevronRight />
          </button>

          {!isThisWeek && (
            <button
              className="dr-today"
              onClick={() => setWeekStart(mondayOf(TODAY))}
            >
              This week
            </button>
          )}
        </div>

        <div className="dr-toggle" role="group" aria-label="Layout">
          <button
            className={layout === 'grid' ? 'on' : ''}
            onClick={() => setLayout('grid')}
          >
            <FiGrid /> Week grid
          </button>

          <button
            className={layout === 'list' ? 'on' : ''}
            onClick={() => setLayout('list')}
          >
            <FiList /> List
          </button>
        </div>
      </div>

      <div className="dr-stats">
        <div className="dr-card">
          <span>Duties this week</span>
          <strong>{loading ? '...' : all.length}</strong>
        </div>

        <div className="dr-card">
          <span>Scheduled hours</span>
          <strong>{loading ? '...' : `${hours} h`}</strong>
        </div>

        <div className="dr-card">
          <span>Days with duties</span>
          <strong>{loading ? '...' : daysWithDuties}</strong>
        </div>
      </div>

      {loading && (
        <p className="dr-off">Loading your duty roster...</p>
      )}

      {!loading && error && (
        <div className="dr-off" role="alert">
          <p>{error}</p>
          <button onClick={() => setWeekStart((current) => addDays(current, 0))}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <div className={`dr-days ${layout}`}>
          {days.map(({ iso, duties }) => (
            <section
              key={iso}
              className={`dr-day ${iso === TODAY ? 'today' : ''}`}
              aria-label={`${weekday(iso)} ${shortDate(iso)}`}
            >
              <header>
                <strong>{weekday(iso)}</strong>
                <span>{shortDate(iso)}</span>
                {iso === TODAY && <em>Today</em>}
              </header>

              {duties.length === 0 ? (
                <p className="dr-off">No duties assigned</p>
              ) : (
                duties.map((duty) => (
                  <button
                    key={duty.id}
                    className={`dr-duty ${duty.status.replace(/\s+/g, '').toLowerCase()}`}
                    onClick={() => setDetail(duty)}
                  >
                    <small>{range(duty.start, duty.end)}</small>
                    <b>{duty.title}</b>
                    <span>
                      <FiMapPin aria-hidden="true" /> {duty.location}
                    </span>
                    <i>{duty.status}</i>
                  </button>
                ))
              )}
            </section>
          ))}
        </div>
      )}

      {detail && (
        <div className="dr-overlay" onClick={() => setDetail(null)}>
          <div
            className="dr-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Duty details"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dr-dlg-head">
              <h2>{detail.title}</h2>
              <button
                aria-label="Close"
                onClick={() => setDetail(null)}
              >
                <FiX />
              </button>
            </div>

            <p>
              {weekday(detail.date)}, {shortDate(detail.date)} ·{' '}
              {range(detail.start, detail.end)}
            </p>

            <p className="dr-muted">
              <FiMapPin aria-hidden="true" /> {detail.location}
            </p>

            <p className="dr-muted">
              <FiUser aria-hidden="true" /> In-charge: {detail.incharge}
            </p>

            {detail.dutyType && <p>Duty type: {detail.dutyType}</p>}
            {detail.shift && <p>Shift: {detail.shift}</p>}
            {detail.department && <p>Department: {detail.department}</p>}

            <p>
              <span
                className={`dr-chip ${detail.status.replace(/\s+/g, '').toLowerCase()}`}
              >
                {detail.status}
              </span>
            </p>

            <div className="dr-actions">
              <button onClick={() => setDetail(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
