import { useState } from 'react'
import { FiActivity, FiAlertTriangle, FiArrowUpRight, FiBookOpen, FiCalendar, FiCheckCircle, FiClock, FiTarget } from 'react-icons/fi'
import { entryPlanningErrors, subjectRequirements } from '../../utils/timetablePlanner'
import { isTeachingPeriod } from '../../utils/timetablePeriods'
import { active, key, timeMinutes } from '../../utils/timetableUtils'

function analyzeSchedule(table, sources, rows, entries, conflicts) {
  const { planning } = table
  const days = new Map((planning.calendar.workingDays || []).map(day => [day, 0]))
  const periods = planning.periods.filter(isTeachingPeriod)
  const conflictsByEntry = new Map()
  for (const issue of conflicts) {
    const id = key(issue.entryId)
    if (!conflictsByEntry.has(id)) conflictsByEntry.set(id, [])
    conflictsByEntry.get(id).push(issue.reason || issue.message)
  }
  const bySubject = new Map()
  const excluded = []

  for (const row of rows) {
    if (!active(row)) continue
    const reasons = conflictsByEntry.get(key(row.id)) || entryPlanningErrors(row, planning, sources, table, entries)
    if (reasons.length) {
      excluded.push({ row, reasons })
      continue
    }
    const start = timeMinutes(row.startTime)
    const end = timeMinutes(row.endTime)
    const count = periods.filter(period => timeMinutes(period.startTime) >= start && timeMinutes(period.endTime) <= end).length
    const subjectId = key(row.subjectId)
    const total = (bySubject.get(subjectId) || 0) + count
    bySubject.set(subjectId, total)
    days.set(row.dayOfWeek, days.get(row.dayOfWeek) + count)
  }

  const subjects = subjectRequirements(sources, table, planning.requirements).map(({ subject, faculty, periodsPerWeek }) => {
    const target = Number.isInteger(periodsPerWeek) && periodsPerWeek > 0 ? periodsPerWeek : null
    const scheduled = bySubject.get(key(subject.id)) || 0
    const remaining = target == null ? 0 : Math.max(0, target - scheduled)
    const extra = target == null ? 0 : Math.max(0, scheduled - target)
    const issue = !target ? 'Target missing' : !faculty.length ? 'Faculty missing' : remaining ? `${remaining} remaining` : extra ? `${extra} over target` : ''
    return { subject, faculty, scheduled, target, remaining, issue }
  })
  const missingTargets = subjects.filter(item => item.target == null).length
  const totalTarget = subjects.reduce((sum, item) => sum + (item.target || 0), 0)
  const remaining = subjects.reduce((sum, item) => sum + item.remaining, 0)
  const scheduled = [...bySubject.values()].reduce((sum, count) => sum + count, 0)

  return {
    subjects, missingTargets, totalTarget, scheduled, remaining, excluded, days,
    perDayCapacity: periods.length,
    completeSubjects: subjects.filter(item => !item.issue).length,
    coverage: totalTarget && !missingTargets ? Math.round((totalTarget - remaining) / totalTarget * 100) : null,
  }
}

export default function TimetableScheduleAnalysis({ table, sources, rows, entries, conflicts, unscheduled = [], onReviewUnscheduled, onInspectEntry }) {
  const [onlyIssues, setOnlyIssues] = useState(false)
  const { subjects, missingTargets, totalTarget, scheduled, remaining, excluded, days, perDayCapacity, completeSubjects, coverage } =
    analyzeSchedule(table, sources, rows, entries, conflicts)
  const issueCount = subjects.length - completeSubjects
  const needsAttention = !subjects.length || issueCount > 0 || excluded.length > 0 || unscheduled.length > 0
  const HealthIcon = needsAttention ? FiAlertTriangle : FiCheckCircle
  const capacity = days.size * perDayCapacity
  const metrics = [
    { label: 'Weekly target coverage', value: coverage == null ? '—' : `${coverage}%`, note: totalTarget ? `${totalTarget} required periods${missingTargets ? ' across known targets' : ''}` : 'Set weekly subject targets', icon: FiTarget },
    { label: 'Valid periods scheduled', value: scheduled, note: 'Passed planning and conflict checks', icon: FiCalendar },
    { label: 'Periods still needed', value: remaining, note: missingTargets ? `${missingTargets} missing subject target${missingTargets === 1 ? '' : 's'}` : 'Across subjects with weekly targets', icon: FiClock },
    { label: 'Subjects on target', value: `${completeSubjects} / ${subjects.length}`, note: 'With an active faculty allocation', icon: FiBookOpen },
  ]

  return <section className="tt-review-analytics" aria-label="Timetable schedule analysis">
    <header className="tt-review-header">
      <div className="tt-review-title">
        <span className="tt-review-icon"><FiActivity aria-hidden="true" /></span>
        <div><h3>Schedule analysis</h3><p>Weekly coverage and teaching capacity for this section</p></div>
      </div>
      <span className={`tt-review-health ${needsAttention ? 'is-warning' : 'is-ready'}`}>
        <HealthIcon aria-hidden="true" />{needsAttention ? 'Needs attention' : 'Targets met'}
      </span>
    </header>

    <dl className="tt-review-metrics">
      {metrics.map(({ label, value, note, icon: Icon }) => <div className="tt-review-metric" key={label}>
        <dt><Icon aria-hidden="true" />{label}</dt>
        <dd><strong>{value}</strong><small>{note}</small></dd>
      </div>)}
    </dl>
    {(excluded.length > 0 || (unscheduled.length > 0 && onReviewUnscheduled)) && <div className="tt-review-actions">
      {excluded.length > 0 && <details className="tt-review-exclusions">
        <summary>{excluded.length === 1 ? '1 scheduled entry was excluded' : `${excluded.length} scheduled entries were excluded`}</summary>
        <ul>{excluded.map(({ row, reasons }) => {
          const name = row.subjectName || sources.subjects.find(subject => key(subject.id) === key(row.subjectId))?.name || 'Scheduled class'
          return <li key={row.id}>
            <strong>{name} <small>{[row.dayOfWeek, row.startTime && row.endTime && `${row.startTime.slice(0, 5)} – ${row.endTime.slice(0, 5)}`].filter(Boolean).join(' · ')}</small></strong>
            <ul>{[...new Set(reasons)].map(reason => <li key={reason}>{reason}</li>)}</ul>
            {onInspectEntry && <button type="button" className="tt-text-button" onClick={() => onInspectEntry(row)}>Open entry <FiArrowUpRight aria-hidden="true" /></button>}
          </li>
        })}</ul>
      </details>}
      {unscheduled.length > 0 && onReviewUnscheduled && <button type="button" className="tt-button" onClick={onReviewUnscheduled} data-no-print>Review planning issues ({unscheduled.length})</button>}
    </div>}

    <div className="tt-review-detail-grid">
      <section className="tt-review-subjects" aria-label="Weekly subject coverage">
        <header>
          <h4>Subject coverage</h4>
          {subjects.length > 0 && <div className="tt-review-filters" role="group" aria-label="Filter subject coverage" data-no-print>
            <button type="button" aria-pressed={!onlyIssues} onClick={() => setOnlyIssues(false)}>All ({subjects.length})</button>
            <button type="button" aria-pressed={onlyIssues} onClick={() => setOnlyIssues(true)}>Needs attention ({issueCount})</button>
          </div>}
        </header>
        {subjects.length ? <ul className="tt-review-subject-list">
          {subjects.map(({ subject, faculty, scheduled: count, target, issue }) => <li key={subject.id} data-filtered={onlyIssues && !issue}>
            <div className="tt-review-subject-name">
              <strong>{subject.subjectCode ? `${subject.subjectCode} · ` : ''}{subject.name}</strong>
              <small>{faculty.length ? `${faculty.length} faculty allocation${faculty.length === 1 ? '' : 's'}` : 'No active faculty allocation'}</small>
            </div>
            <div className="tt-review-subject-progress">
              <span>{count}{target != null && ` / ${target}`} periods</span>
              {target != null && <progress max={target} value={Math.min(count, target)} aria-label={`${subject.name} weekly target coverage`} />}
            </div>
            <span className={`tt-review-health ${issue ? 'is-warning' : 'is-ready'}`}>{issue || 'Complete'}</span>
          </li>)}
        </ul> : <p className="tt-review-empty">No active subject requirements were found.</p>}
        {onlyIssues && subjects.length > 0 && !issueCount && <p className="tt-review-empty" role="status" data-no-print>All subjects are on target.</p>}
      </section>

      <section className="tt-review-days" aria-label="Weekly section load">
        <header><h4>Weekly section load</h4><p>Valid teaching periods in the standard week</p></header>
        {capacity > 0 ? <>
          <div className="tt-review-capacity"><strong>{scheduled} <small>/ {capacity} periods</small></strong><span>{Math.round(scheduled / capacity * 100)}% used</span></div>
          <ul>{Array.from(days, ([day, count]) => <li className="tt-review-day" key={day}>
            <abbr title={day}>{day.slice(0, 3)}</abbr>
            <meter aria-label={`${day} teaching periods used`} max={perDayCapacity} value={count} />
            <strong>{count} / {perDayCapacity}</strong>
          </li>)}</ul>
          <p className="tt-review-capacity-note">{capacity >= scheduled
            ? `${capacity - scheduled} periods without a valid class across ${days.size} working days`
            : `${scheduled - capacity} periods above weekly capacity`}</p>
        </> : <p className="tt-review-empty">Configure working days and teaching periods to see section load.</p>}
      </section>
    </div>
  </section>
}
