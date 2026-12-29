using System.Data;
using BTech.DTOs.Electives;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories
{
    public class StudentElectiveSelectionRepository
        : IStudentElectiveSelectionRepository
    {
        private readonly ITenantConnectionFactory _tenantConnections;
        private readonly ILogger<StudentElectiveSelectionRepository> _logger;

        public StudentElectiveSelectionRepository(
            ITenantConnectionFactory tenantConnections,
            ILogger<StudentElectiveSelectionRepository> logger)
        {
            _tenantConnections = tenantConnections;
            _logger = logger;
        }

        // ============================================================
        // CREATE STUDENT ELECTIVE SELECTION
        // SP: sp_student_elective_selection_create
        // ============================================================

        public async Task<long> CreateAsync(
            long collegeId,
            long studentId,
            CreateStudentElectiveSelectionDto request,
            long createdBy)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            await using var tx = await connection.BeginTransactionAsync();
            var group = await connection.QuerySingleOrDefaultAsync<ElectiveGroupResponseDto>("""
                SELECT selection_start_date AS SelectionStartDate,selection_end_date AS SelectionEndDate
                FROM elective_groups WHERE elective_group_id=@ElectiveGroupId AND college_id=@collegeId
                  AND status=1 AND deleted_at IS NULL AND academic_year_id=@AcademicYearId AND semester_id=@SemesterId
                  AND NOT EXISTS(SELECT 1 FROM elective_proposals WHERE published_group_id=@ElectiveGroupId AND college_id=@collegeId)
                FOR UPDATE
                """, new { collegeId, request.ElectiveGroupId, request.AcademicYearId, request.SemesterId }, tx);
            if (group == null)
                throw new BTech.Services.ContractException(409, "GROUP_CLOSED", "This group is unavailable for selection.");
            if (group.SelectionStartDate != null || group.SelectionEndDate != null)
            {
                var zone = await connection.QuerySingleAsync<string>(
                    "SELECT timezone FROM colleges WHERE college_id=@collegeId", new { collegeId }, tx);
                var today = TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, zone).Date;
                if (today < group.SelectionStartDate || today > group.SelectionEndDate)
                    throw new BTech.Services.ContractException(409, "GROUP_DATES", "The selection period is closed.");
            }
            var parameters = new
            {
                p_college_id = collegeId,
                p_student_id = studentId,
                p_elective_group_id = request.ElectiveGroupId,
                p_subject_id = request.SubjectId,
                p_academic_year_id = request.AcademicYearId,
                p_semester_id = request.SemesterId,
                p_remarks = request.Remarks,
                p_created_by = createdBy
            };

            _logger.LogInformation(
                "Creating student elective selection. " +
                "CollegeId={CollegeId}, StudentId={StudentId}, " +
                "ElectiveGroupId={ElectiveGroupId}, SubjectId={SubjectId}",
                collegeId,
                studentId,
                request.ElectiveGroupId,
                request.SubjectId);

            var result = await connection.QuerySingleAsync<long>(
                "sp_student_elective_selection_create",
                parameters, tx, commandType: CommandType.StoredProcedure);
            await tx.CommitAsync();
            return result;
        }

        // ============================================================
        // GET STUDENT ELECTIVE SELECTIONS
        // SP: sp_student_elective_selection_list
        // ============================================================

        public async Task<IEnumerable<StudentElectiveSelectionResponseDto>>
            GetByStudentAsync(
                long collegeId,
                long studentId)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            var parameters = new
            {
                p_college_id = collegeId,
                p_student_id = studentId
            };

            _logger.LogInformation(
                "Getting student elective selections. " +
                "CollegeId={CollegeId}, StudentId={StudentId}",
                collegeId,
                studentId);

            return await connection.QueryAsync<
                StudentElectiveSelectionResponseDto>(
                "sp_student_elective_selection_list",
                parameters,
                commandType: CommandType.StoredProcedure);
        }
    }
}