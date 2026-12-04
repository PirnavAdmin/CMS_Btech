import { describe, expect, it } from 'vitest'
import { ANNOUNCEMENT_MAX_PDF_BYTES, localDay, validateActivity, validateAnnouncementPdf } from '../utils/meetingSchedule'

describe('meeting and event scheduling', () => {
  const form = { title: 'Academic Council', start: '2026-11-11T09:00', end: '2026-11-11T10:00' }
  it('requires scheduling fields and rejects equal, reversed and invalid times', () => {
    expect(validateActivity(form, 'meeting')).toEqual({})
    expect(validateActivity({}, 'meeting')).toMatchObject({ title: expect.any(String), start: expect.any(String), end: expect.any(String) })
    expect(validateActivity({ ...form, end: form.start }, 'meeting').end).toBeTruthy()
    expect(validateActivity({ ...form, end: '2026-11-11T08:00' }, 'meeting').end).toBeTruthy()
    expect(validateActivity({ ...form, start: 'invalid' }, 'meeting').start).toBeTruthy()
  })
  it('restricts meetings to one date while allowing events across dates', () => {
    const overnight = { ...form, end: '2026-11-12T10:00' }
    expect(validateActivity(overnight, 'meeting').end).toBeTruthy()
    expect(validateActivity(overnight, 'event')).toEqual({})
  })
  it('validates optional capacity and registration deadline', () => {
    expect(validateActivity({ ...form, capacity: '1.5', deadline: '2026-11-11T09:01' }, 'event')).toMatchObject({ capacity: expect.any(String), deadline: expect.any(String) })
    expect(validateActivity({ ...form, capacity: '1', deadline: form.start }, 'event')).toEqual({})
    expect(validateActivity({ ...form, capacity: '-2' }, 'event').capacity).toBeTruthy()
  })
  it('keeps calendar selections in local calendar dates', () => {
    expect(localDay(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01')
    expect(localDay('invalid')).toBe('')
  })
  it('validates announcement and holiday circulars', () => {
    const notice = {
      title: 'Sankranti Holidays',
      description: 'College remains closed from Jan 14 to Jan 16.',
      category: 'Holiday',
      isHoliday: true,
      holidayDate: '2027-01-14',
      holidayEndDate: '2027-01-16',
      publishedOn: '2027-01-10T09:00',
      validTill: '2027-01-16T23:59',
    }
    expect(validateActivity(notice, 'announcement')).toEqual({})
    expect(validateActivity({}, 'announcement')).toMatchObject({
      title: expect.any(String),
      description: expect.any(String),
      publishedOn: expect.any(String),
    })
    expect(validateActivity({ ...notice, holidayDate: '' }, 'announcement').holidayDate).toBeTruthy()
    expect(validateActivity({ ...notice, holidayEndDate: '2027-01-13' }, 'announcement').holidayEndDate).toBeTruthy()
    expect(validateActivity({ ...notice, validTill: '2027-01-09T09:00' }, 'announcement').validTill).toBeTruthy()
  })
  it('requires a valid PDF under 10 MB when publishing Examination announcements', () => {
    const baseExam = {
      title: 'End-Sem Exam Schedule',
      description: 'B.Tech End-Semester Examination Timetable.',
      category: 'Examination',
      status: 'ACTIVE',
      publishedOn: '2027-01-10T09:00',
    }
    expect(validateActivity(baseExam, 'announcement').attachment).toBeTruthy()
    expect(validateActivity({ ...baseExam, status: 'DRAFT' }, 'announcement')).toEqual({})
    const validPdf = new File(['%PDF-1.4\n%%EOF'], 'exam-schedule.pdf', { type: 'application/pdf' })
    expect(validateActivity({ ...baseExam, examScheduleFile: validPdf }, 'announcement')).toEqual({})
    expect(validateActivity({ ...baseExam, attachments: [{ attachmentId: 1, fileName: 'saved.pdf' }] }, 'announcement')).toEqual({})
    expect(validateActivity({ ...baseExam, attachments: [{ attachmentId: 1, fileName: 'saved.pdf' }], removeAttachment: true }, 'announcement').attachment).toBeTruthy()

    const badType = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    expect(validateAnnouncementPdf(badType)).toBeTruthy()
    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' })
    expect(validateAnnouncementPdf(emptyPdf)).toBeTruthy()
    const oversized = { name: 'huge.pdf', type: 'application/pdf', size: ANNOUNCEMENT_MAX_PDF_BYTES + 1 }
    expect(validateAnnouncementPdf(oversized)).toBeTruthy()
  })
})

