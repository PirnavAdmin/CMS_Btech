import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiPrinter } from 'react-icons/fi'
import './AnnouncementPrintDocuments.css'

const display = value => value == null || String(value).trim() === '' ? '—' : String(value)
const dateLabel = value => {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : '—'
}

export default function AnnouncementPrintDocuments({ announcement }) {
  const [printKind, setPrintKind] = useState('')
  const schedule = announcement?.examSchedule
  const isExamination = String(announcement?.category || announcement?.categoryName || '').toLowerCase() === 'examination'

  useEffect(() => {
    if (!printKind) return undefined
    const finish = () => setPrintKind('')
    window.addEventListener('afterprint', finish)
    const frame = window.requestAnimationFrame(() => window.print())
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('afterprint', finish)
    }
  }, [printKind])

  if (!isExamination || !schedule) return null

  return <>
    <div className="announcement-print-actions">
      <button type="button" onClick={() => setPrintKind('circular')}><FiPrinter aria-hidden="true" />Print circular / Save as PDF</button>
      <button type="button" onClick={() => setPrintKind('schedule')}><FiPrinter aria-hidden="true" />Print selected exam session / Save as PDF</button>
    </div>
    {typeof document !== 'undefined' && createPortal(
      <article className={`announcement-print-document${printKind ? ' is-active' : ''}`} aria-hidden={!printKind}>
        {printKind === 'circular' ? <div className="announcement-print-page">
          <header>
            <p>{display(announcement.collegeName)}</p>
            <h1>Examination Circular</h1>
            <strong>{display(announcement.referenceNo)}</strong>
          </header>
          <h2>{display(announcement.title)}</h2>
          <dl>
            <div><dt>Academic Year</dt><dd>{display(schedule.academicYear || announcement.academicYearName)}</dd></div>
            <div><dt>Published</dt><dd>{dateLabel(announcement.publishedOn)}</dd></div>
            <div><dt>Audience</dt><dd>{display(announcement.audienceLabel || announcement.targetAudience)}</dd></div>
            <div><dt>Examination</dt><dd>{display(schedule.examName)}</dd></div>
          </dl>
          <section><h3>Circular</h3><p>{display(announcement.description || announcement.message)}</p></section>
          <footer>Examination Cell</footer>
        </div> : <div className="announcement-print-page">
          <header>
            <p>{display(announcement.collegeName)}</p>
            <h1>Examination Schedule</h1>
            <strong>{display(announcement.referenceNo)}</strong>
          </header>
          <h2>{display(schedule.examName)}</h2>
          <dl>
            <div><dt>Academic Year</dt><dd>{display(schedule.academicYear || announcement.academicYearName)}</dd></div>
            <div><dt>Subject</dt><dd>{display(schedule.subjectName)}{schedule.subjectCode ? ` (${schedule.subjectCode})` : ''}</dd></div>
            <div><dt>Section</dt><dd>{display(schedule.sectionName)}</dd></div>
            <div><dt>Date</dt><dd>{dateLabel(schedule.examDate)}</dd></div>
            <div><dt>Time</dt><dd>{display(schedule.startTime)} – {display(schedule.endTime)}</dd></div>
            <div><dt>Reporting Time</dt><dd>{display(schedule.reportingTime)}</dd></div>
            <div><dt>Room</dt><dd>{display(schedule.classroomName)}</dd></div>
          </dl>
          {schedule.instructions && <section><h3>Instructions</h3><p>{schedule.instructions}</p></section>}
          <footer>Examination Cell</footer>
        </div>}
      </article>,
      document.body,
    )}
  </>
}
