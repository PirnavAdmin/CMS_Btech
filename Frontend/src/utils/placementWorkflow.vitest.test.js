import { describe, expect, test } from 'vitest'
import {
  applyTimePreset,
  canFinalizeSelection,
  isHttpUrl,
  placementLpaHint,
  placementMoneyRange,
  validatePlacementForm,
} from './placementWorkflow'

describe('placementWorkflow helpers', () => {
  test('formats CTC ranges cleanly and hints LPA amounts', () => {
    expect(placementMoneyRange(450000, 650000)).toContain('4,50,000')
    expect(placementMoneyRange(450000, 650000)).toContain('6,50,000')
    expect(placementMoneyRange(600000, 600000)).toBe(placementMoneyRange(null, 600000))
    expect(placementMoneyRange('', '')).toBe('—')

    expect(placementLpaHint(600000)).toBe('≈ 6.00 LPA')
    expect(placementLpaHint(6)).toContain('6 LPA')
    expect(placementLpaHint(600000, 'USD')).toBe('')
  })

  test('guards SELECTED decision unless interviews passed or status allows finalization', () => {
    const shortlistedApp = { id: '10', applicationId: 10, applicationStatus: 'SHORTLISTED' }
    const progressedApp = { id: '10', applicationId: 10, applicationStatus: 'IN_PROGRESS' }
    const passedRound = [{ applicationId: 10, interviewStatus: 'COMPLETED', interviewResult: 'PASSED' }]
    const failedRound = [{ applicationId: 10, interviewStatus: 'COMPLETED', interviewResult: 'FAILED' }]

    expect(canFinalizeSelection(shortlistedApp, passedRound)).toBe(false)
    expect(canFinalizeSelection(progressedApp, passedRound)).toBe(true)
    expect(canFinalizeSelection(progressedApp, failedRound)).toBe(false)

    const errors = validatePlacementForm('offer', {
      applicationId: '10',
      selectionStatus: 'SELECTED',
      role: '',
    }, { applications: [shortlistedApp], interviews: [] })

    expect(errors.role).toBeTruthy()
    expect(errors.selectionStatus).toContain('interview round')
  })

  test('validates drive numeric constraints cleanly', () => {
    const errors = validatePlacementForm('drive', {
      companyId: '1',
      title: 'Campus Drive 2026',
      role: 'Software Engineer',
      driveStartAt: '2026-12-10T10:00',
      ctcMin: '-500',
      vacancies: '0',
    })
    expect(errors.ctcMin).toBeTruthy()
    expect(errors.vacancies).toBeTruthy()
  })

  test('applies quick time presets cleanly and checks meeting URL protocol', () => {
    expect(applyTimePreset('2026-12-04T01:20', '09:30')).toBe('2026-12-04T09:30')
    expect(applyTimePreset('', '18:00', '2026-12-04T10:00', 1)).toBe('2026-12-05T18:00')
    expect(isHttpUrl('https://meet.google.com/abc-defg-hij')).toBe(true)
    expect(isHttpUrl('meet.google.com/abc')).toBe(false)

    const urlErrors = validatePlacementForm('drive', {
      companyId: '1',
      title: 'Virtual Drive',
      role: 'Developer',
      driveStartAt: '2026-12-10T10:00',
      driveType: 'VIRTUAL',
      meetingUrl: 'meet.google.com/abc',
    })
    expect(urlErrors.meetingUrl).toContain('http://')
  })
})
