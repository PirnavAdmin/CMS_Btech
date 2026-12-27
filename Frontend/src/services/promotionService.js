import { studentPromotionApi } from '../api/apiEndpoints'
import eventBus, { ERP_EVENTS } from './eventBus'


const eligibilityKey = (studentId) => String(studentId ?? '').trim()
const isEligible = (student) =>
  String(student?.eligibilityStatus ?? student?.status ?? '').trim().toUpperCase() === 'ELIGIBLE'
const semesterNumber = (value) => parseInt(String(value ?? '').replace(/\D/g, ''), 10) || 0

class PromotionService {
  async setEligibilityStatus(studentId, eligibilityStatus, collegeId) {
    const id = eligibilityKey(studentId)
    if (!id) throw new Error('A valid student is required to update promotion eligibility.')
    const normalized = String(eligibilityStatus || '').trim().toUpperCase()
    if (!['ELIGIBLE', 'INELIGIBLE', 'NOT_ELIGIBLE'].includes(normalized)) throw new Error('Invalid promotion eligibility status.')
    const apiStatus = normalized === 'INELIGIBLE' ? 'NOT_ELIGIBLE' : normalized

    if (collegeId) {
      await studentPromotionApi.updateEligibilityStatus(id, apiStatus, { collegeId })
    } else {
      await studentPromotionApi.updateEligibilityStatus(id, apiStatus)
    }
    return apiStatus
  }

  async getDashboard(params = {}) {
    try {
      return await studentPromotionApi.getDashboard(params)
    } catch {
      return null
    }
  }

  async getHistory(params = {}) {
    const pageSize = 100
    const history = []
    for (let pageNumber = 1; ; pageNumber += 1) {
      const rows = await studentPromotionApi.getHistory({ ...params, pageNumber, pageSize })
      history.push(...rows.map(row => ({
        ...row,
        status: String(row.promotionStatus || row.status).toUpperCase() === 'APPROVED'
          ? semesterNumber(row.fromSemester) > 0 && semesterNumber(row.fromSemester) === semesterNumber(row.toSemester) ? 'Completed' : 'Promoted'
          : row.promotionStatus || row.status,
      })))
      if (rows.length < pageSize) return history
    }
  }

  async promoteBulk(students, promotionScope) {
    if (!students || !students.length) {
      throw new Error('Select at least one valid student for promotion.')
    }

    // The promotion screen can pass this only after an administrator confirms the override.
    if (!students.every(isEligible) && promotionScope.allowEligibilityOverride !== true) {
      throw new Error('Every selected student must be marked eligible before promotion.')
    }

    const currentSemester = semesterNumber(promotionScope.currentSemester)
    const degreeConferred = promotionScope.degreeConferred === true
    const studentIds = [...new Set(students.map(student => Number(student.studentId ?? student.id)))]
    const branchId = Number(promotionScope.branchId)
    const academicYearId = Number(promotionScope.currentAcademicYearId)
    const targetAcademicYearId = Number(promotionScope.targetAcademicYearId || academicYearId)
    const targetSemesterId = Number(promotionScope.targetSemesterId)
    const validId = value => Number.isSafeInteger(value) && value > 0
    if (![...studentIds, branchId, academicYearId, targetAcademicYearId, targetSemesterId, currentSemester].every(validId)) {
      throw new Error('Select saved students and a saved target semester before promoting.')
    }

    const result = await studentPromotionApi.promoteBulkAtomic({
      ...(promotionScope.collegeId ? { collegeId: Number(promotionScope.collegeId) || promotionScope.collegeId } : {}),
      studentIds, branchId, academicYearId, targetAcademicYearId, targetSemesterId,
      targetSectionId: Number(promotionScope.targetSectionId) || null,
      currentSemester, nextSemester: degreeConferred ? currentSemester : currentSemester + 1,
      degreeConferred, eligibilityStatus: 'ELIGIBLE', remarks: promotionScope.remarks,
    })
    eventBus.emit(ERP_EVENTS.PROMOTION_EXECUTED, { studentIds })
    return result
  }
}

export const promotionService = new PromotionService()
export default promotionService
