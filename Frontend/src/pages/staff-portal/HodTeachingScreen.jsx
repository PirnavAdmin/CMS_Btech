import { useState } from 'react'
import { FacultyEmbeddedScreen } from '../../features/faculty/FacultyWorkspacePage.jsx'
import FacultyAttendance from '../portals/FacultyAttendance.jsx'
import FacultySelfAttendance from '../portals/FacultySelfAttendance.jsx'
import TeachingMarks from '../portals/TeachingMarks.jsx'
import TeachingLeave from '../portals/TeachingLeave.jsx'
import { FacultyLibraryDashboard } from '../portals/FacultyLibrary.jsx'
import { usePortalData } from '../../hooks/usePortalData.js'
import { teachingService } from '../../services/portals/teachingService.js'
import '../portals/teaching-portal.css'
import '../portals/faculty-restored.css'

export const HOD_TEACHING_SCREEN_MAP = Object.freeze({
  'hod-attendance': 'attendance',
  'my-attendance': 'my-attendance',
  'hod-subjects': 'subjects',
  'hod-syllabus': 'syllabus',
  'hod-marks': 'marks',
  'hod-exams': 'exams',
  'hod-timetable': 'timetable',
  'hod-assignments': 'assignments',
  'hod-library': 'library',
  'hod-announcements': 'announcements',
  'hod-materials': 'materials',
  leave: 'leave',
  'hod-payslips': 'payslips',
  'meetings-events': 'meetings',
})

export const HOD_TEACHING_KEYS = new Set(Object.keys(HOD_TEACHING_SCREEN_MAP))

const HOD_TEACHING_LINKS = Object.freeze({
  dashboard: '/staff-portal/dashboard',
  attendance: '/staff-portal/hod-attendance',
  marks: '/staff-portal/hod-marks',
})

function HodEmbeddedAttendance() {
  const [summaryTarget, setSummaryTarget] = useState(null)
  return (
    <main className="portal-page tf-page fa-attendance-page">
      <header className="tf-heading">
        <div>
          <p className="portal-eyebrow">DIGITAL CAMPUS / HEAD OF DEPARTMENT</p>
          <h1>Student Attendance</h1>
          <p>Record, manage and review daily classroom attendance for your assigned sections.</p>
        </div>
        <div className="fa-summary-anchor" ref={setSummaryTarget} />
      </header>
      <FacultyAttendance summaryTarget={summaryTarget} />
    </main>
  )
}

function HodEmbeddedMarks() {
  const { data, error, loading } = usePortalData(teachingService, 'getMarksWorkspace')
  return (
    <main className="portal-page tf-page restored-faculty-page">
      <header className="tf-heading">
        <div>
          <h1>Marks Entry</h1>
          <p>Select your subject and assessment, enter marks and review your class roster.</p>
        </div>
      </header>
      <TeachingMarks data={data || { assignments: [], students: [] }} loadError={error} loading={loading} />
    </main>
  )
}

function HodEmbeddedLeave() {
  const [summaryTarget, setSummaryTarget] = useState(null)
  return (
    <main className="portal-page tf-page restored-faculty-page tl-page">
      <header className="tf-heading">
        <div>
          <h1>Leave Management</h1>
          <p>Review your balance, apply for leave and track requests.</p>
        </div>
        <div className="tl-summary-anchor" ref={setSummaryTarget} />
      </header>
      <TeachingLeave summaryTarget={summaryTarget} />
    </main>
  )
}

export default function HodTeachingScreen({ screen }) {
  const facultyScreen = HOD_TEACHING_SCREEN_MAP[screen]
  if (!facultyScreen) return null

  return (
    <div className="hod-teaching-mirror faculty-portal-shell" data-hod-teaching-screen={facultyScreen}>
      {facultyScreen === 'attendance' && <HodEmbeddedAttendance />}
      {facultyScreen === 'my-attendance' && <FacultySelfAttendance />}
      {facultyScreen === 'marks' && <HodEmbeddedMarks />}
      {facultyScreen === 'leave' && <HodEmbeddedLeave />}
      {facultyScreen === 'library' && <FacultyLibraryDashboard />}
      {!['attendance', 'my-attendance', 'marks', 'leave', 'library'].includes(facultyScreen) && (
        <FacultyEmbeddedScreen key={facultyScreen} screen={facultyScreen} portalLinks={HOD_TEACHING_LINKS} />
      )}
    </div>
  )
}
