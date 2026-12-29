using BTech.DTOs.Electives;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;
using System.Data;

namespace BTech.Repositories.Implementations
{
    public class ElectiveApprovalRepository : IElectiveApprovalRepository
    {
        private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
        private readonly ILogger<ElectiveApprovalRepository> _logger;

        public ElectiveApprovalRepository(
            BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
            ILogger<ElectiveApprovalRepository> logger)
        {
            _tenantConnections = tenantConnections;
            _logger = logger;
        }

        private MySqlConnection CreateConnection()
        {
            

            return _tenantConnections.CreateConnection();
        }

        public async Task<IEnumerable<ElectiveApprovalResponseDto>> GetAllAsync(
            long collegeId,
            ElectiveApprovalListRequestDto request)
        {
            await using var connection = CreateConnection();

            try
            {
                await connection.OpenAsync();

                var parameters = new DynamicParameters();

                parameters.Add(
                    "p_college_id",
                    collegeId,
                    DbType.Int64);

                parameters.Add(
                    "p_academic_year_id",
                    request.AcademicYearId,
                    DbType.Int64);

                parameters.Add(
                    "p_course_id",
                    request.CourseId,
                    DbType.Int64);

                parameters.Add(
                    "p_branch_id",
                    request.BranchId,
                    DbType.Int64);

                parameters.Add(
                    "p_semester_id",
                    request.SemesterId,
                    DbType.Int64);

                parameters.Add(
                    "p_elective_group_id",
                    request.ElectiveGroupId,
                    DbType.Int64);

                parameters.Add(
                    "p_approval_status",
                    string.IsNullOrWhiteSpace(request.ApprovalStatus)
                        ? null
                        : request.ApprovalStatus.Trim(),
                    DbType.String);

                parameters.Add(
                    "p_search",
                    string.IsNullOrWhiteSpace(request.Search)
                        ? null
                        : request.Search.Trim(),
                    DbType.String);

                var result =
                    await connection.QueryAsync<ElectiveApprovalResponseDto>(
                        "sp_elective_approval_list",
                        parameters,
                        commandType: CommandType.StoredProcedure);

                // Legacy selections start pending. The approval procedure only
                // creates an approval row when someone records a decision.
                if (!string.IsNullOrWhiteSpace(request.ApprovalStatus) &&
                    !string.Equals(request.ApprovalStatus.Trim(), "PENDING", StringComparison.OrdinalIgnoreCase))
                    return result;

                var pending = await connection.QueryAsync<ElectiveApprovalResponseDto>("""
                    SELECT sel.selection_id AS SelectionId, s.student_id AS StudentId,
                           s.student_code AS StudentCode, s.full_name AS StudentName,
                           g.elective_group_id AS ElectiveGroupId, g.group_code AS GroupCode, g.group_name AS GroupName,
                           sub.subject_id AS SubjectId, sub.subject_code AS SubjectCode, sub.subject_name AS SubjectName,
                           sel.selection_status AS ApprovalStatus
                    FROM student_elective_selections sel
                    JOIN students s ON s.student_id=sel.student_id AND s.college_id=@collegeId AND s.deleted_at IS NULL
                    JOIN elective_groups g ON g.elective_group_id=sel.elective_group_id AND g.college_id=@collegeId AND g.deleted_at IS NULL
                    JOIN subjects sub ON sub.subject_id=sel.subject_id AND sub.college_id=@collegeId
                    WHERE sel.selection_status='PENDING'
                      AND NOT EXISTS (SELECT 1 FROM elective_approvals ea WHERE ea.selection_id=sel.selection_id)
                      AND NOT EXISTS (SELECT 1 FROM elective_proposals p WHERE p.published_group_id=g.elective_group_id)
                      AND (@AcademicYearId IS NULL OR sel.academic_year_id=@AcademicYearId)
                      AND (@CourseId IS NULL OR g.course_id=@CourseId)
                      AND (@BranchId IS NULL OR g.branch_id=@BranchId)
                      AND (@SemesterId IS NULL OR g.semester_id=@SemesterId)
                      AND (@ElectiveGroupId IS NULL OR g.elective_group_id=@ElectiveGroupId)
                      AND (@Search IS NULL OR s.student_code LIKE @Search OR s.full_name LIKE @Search
                           OR g.group_code LIKE @Search OR g.group_name LIKE @Search
                           OR sub.subject_code LIKE @Search OR sub.subject_name LIKE @Search)
                    ORDER BY sel.selection_id DESC
                    """, new { collegeId, request.AcademicYearId, request.CourseId, request.BranchId,
                        request.SemesterId, request.ElectiveGroupId,
                        Search = string.IsNullOrWhiteSpace(request.Search) ? null : $"%{request.Search.Trim()}%" });
                return result.Concat(pending);
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Error retrieving elective approvals for CollegeId {CollegeId}",
                    collegeId);

                throw;
            }
        }

        public async Task<ElectiveApprovalResponseDto?> UpdateAsync(
            long collegeId,
            long selectionId,
            ElectiveApprovalRequestDto request,
            long approvedBy)
        {
            await using var connection = CreateConnection();

            try
            {
                await connection.OpenAsync();
                await ElectiveGroupRepository.GuardLegacySelection(connection, collegeId, selectionId);

                var parameters = new DynamicParameters();

                parameters.Add(
                    "p_college_id",
                    collegeId,
                    DbType.Int64);

                parameters.Add(
                    "p_selection_id",
                    selectionId,
                    DbType.Int64);

                parameters.Add(
                    "p_approval_status",
                    request.ApprovalStatus?.Trim(),
                    DbType.String);

                parameters.Add(
                    "p_remarks",
                    string.IsNullOrWhiteSpace(request.Remarks)
                        ? null
                        : request.Remarks.Trim(),
                    DbType.String);

                parameters.Add(
                    "p_approved_by",
                    approvedBy,
                    DbType.Int64);

                var result =
                    await connection.QueryFirstOrDefaultAsync<ElectiveApprovalResponseDto>(
                        "sp_elective_approval_update",
                        parameters,
                        commandType: CommandType.StoredProcedure);

                return result;
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Error updating elective approval for CollegeId {CollegeId}, SelectionId {SelectionId}",
                    collegeId,
                    selectionId);

                throw;
            }
        }
    }
}
