import { describe, expect, it } from 'vitest'
import { localDay, validateActivity } from '../utils/meetingSchedule'

describe('meeting and event scheduling', () => {
  const form = { title: 'Academic Council', start: '2026-11-11T09:00', end: '2026-11-11T10:00' }
  it('accepts optional meeting category names and rejects numbers and repeated separators', () => {
    for (const category of ['', 'Student Orientation', 'Parent-Teacher', 'Research & Development', 'Staff/Faculty', "Dean's Office", '\u0c38\u0c2d']) {
      expect(validateActivity({ ...form, category }, 'meeting').category).toBeUndefined()
    }
    for (const category of ['   ', '58484', 'Student Orientation 58484&^&*', 'Review 123', 'Staff && Faculty', 'Tech!!!']) {
      expect(validateActivity({ ...form, category }, 'meeting').category).toBeTruthy()
    }
  })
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
  it('accepts only optional positive integer capacities within the API range', () => {
    for (const capacity of ['', null, '1', '2147483647']) {
      expect(validateActivity({ ...form, capacity }, 'event').capacity).toBeUndefined()
    }
    for (const capacity of [0, '0', '-1', '1.5', '1e3', 'abc', '2147483648', '123456789012345']) {
      expect(validateActivity({ ...form, capacity }, 'event').capacity).toContain('2,147,483,647')
    }
  })
  it('checks the current minute for new meetings and permits historical edits', () => {
    expect(validateActivity(form, 'meeting', '2026-11-11T09:01').start).toContain('past')
    expect(validateActivity(form, 'meeting', form.start)).toEqual({})
    expect(validateActivity(form, 'meeting')).toEqual({})
  })
  it('rejects earlier event starts only when a creation minimum is supplied', () => {
    expect(validateActivity(form, 'event', '2026-11-11T09:01').start).toContain('past')
    expect(validateActivity(form, 'event', form.start)).toEqual({})
    expect(validateActivity(form, 'event')).toEqual({})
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
  it.each(['announcement', 'event', 'meeting'])('checks %s title characters', kind => {
    for (const title of ['shhfuhui098978657465*&^T', '12345', 'Notice!!!', 'Holiday ! @ #']) {
      expect(validateActivity({ title }, kind).title).toBeTruthy()
    }
    for (const title of ['Sankranti Holidays / End-Sem Lab Schedule', 'C++ Workshop: 2027', 'Arts & Science', '\u0c38\u0c46\u0c32\u0c35\u0c41 2027']) {
      expect(validateActivity({ title, isHoliday: kind === 'announcement' }, kind).title).toBeUndefined()
    }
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
    expect(validateActivity(notice, 'announcement', notice.publishedOn)).toEqual({})
    expect(validateActivity(notice, 'announcement', '2027-01-10T09:01').publishedOn).toContain('cannot be in the past')
    expect(validateActivity({}, 'announcement')).toMatchObject({
      title: expect.any(String),
      description: expect.any(String),
      publishedOn: expect.any(String),
    })
    expect(validateActivity({ ...notice, holidayDate: '' }, 'announcement').holidayDate).toBeTruthy()
    expect(validateActivity({ ...notice, holidayEndDate: '2027-01-13' }, 'announcement').holidayEndDate).toBeTruthy()
    expect(validateActivity({ ...notice, validTill: '2027-01-09T09:00' }, 'announcement').validTill).toBeTruthy()
  })
})

