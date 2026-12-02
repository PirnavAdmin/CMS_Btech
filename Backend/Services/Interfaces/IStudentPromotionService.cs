using BTech.DTOs.StudentPromotion;

namespace BTech.Services.Interfaces
{
    public interface IStudentPromotionService
    {
        // =====================================================
        // GET ELIGIBLE STUDENTS
        // =====================================================

        Task<List<EligibleStudentDto>> GetEligibleStudentsAsync(
            long? collegeId,
            long branchId,
            long academicYearId,
            int semesterNumber);


        // =====================================================
        // GET STUDENT ELIGIBILITY
        // =====================================================

        Task<EligibleStudentDto?> GetStudentEligibilityAsync(
            long? collegeId, long studentId);


        // =====================================================
        // PROMOTE SINGLE STUDENT
        // =====================================================

        Task<PromotionResponseDto?> PromoteStudentAsync(
            PromoteStudentRequestDto request,
            long? collegeId = null);


        // =====================================================
        // PROMOTE MULTIPLE STUDENTS
        // =====================================================

        Task<List<PromotionResponseDto>> PromoteStudentsBulkAsync(
            BulkPromoteStudentRequestDto request);


        // =====================================================
        // GET PROMOTED STUDENTS
        // =====================================================

        Task<List<PromotionResponseDto>> GetPromotedStudentsAsync(
            long? collegeId,
            long? branchId,
            long? academicYearId,
            int? semesterNumber);


        // =====================================================
        // GET PROMOTION HISTORY
        // =====================================================

        Task<List<PromotionResponseDto>> GetPromotionHistoryAsync(
            long? collegeId,
            long studentId);


        // =====================================================
        // GET COMPLETE PROMOTION HISTORY
        // =====================================================

        Task<List<CompletePromotionHistoryDto>>
            GetCompletePromotionHistoryAsync(long? collegeId, long studentId);


        // =====================================================
        // UPDATE ELIGIBILITY STATUS
        // =====================================================

        Task UpdateEligibilityStatusAsync(
            long? collegeId, long studentId, string eligibilityStatus, long reviewerId);
    }
}