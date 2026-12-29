using System.Data;
using System.Text.Json;
using BTech.DTOs.Electives;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories
{
    public class ElectiveGroupRepository : IElectiveGroupRepository
    {
        private readonly ITenantConnectionFactory _tenantConnections;
        private readonly ILogger<ElectiveGroupRepository> _logger;

        public ElectiveGroupRepository(
            ITenantConnectionFactory tenantConnections,
            ILogger<ElectiveGroupRepository> logger)
        {
            _tenantConnections = tenantConnections;
            _logger = logger;
        }

        // ============================================================
        // GET ELECTIVE GROUPS
        // SP: sp_elective_group_list
        // ============================================================

        public async Task<IEnumerable<ElectiveGroupResponseDto>> GetAllAsync(
            long collegeId,
            ElectiveGroupListRequestDto request)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            var parameters = new
            {
                p_college_id = collegeId,
                p_course_id = request.CourseId,
                p_branch_id = request.BranchId,
                p_semester_id = request.SemesterId,
                p_academic_year_id = request.AcademicYearId,
                p_status = request.Status,
                p_search = string.IsNullOrWhiteSpace(request.Search)
                    ? null
                    : request.Search.Trim()
            };

            _logger.LogInformation(
                "Getting elective groups. CollegeId={CollegeId}",
                collegeId);

            var groups = (await connection.QueryAsync<ElectiveGroupResponseDto>(
                "sp_elective_group_list", parameters, commandType: CommandType.StoredProcedure)).AsList();
            if (groups.Count == 0) return groups;
            var fields = await connection.QueryAsync<ElectiveGroupResponseDto>("""
                SELECT g.elective_group_id AS ElectiveGroupId,COALESCE(g.elective_type,'Elective') AS ElectiveType,
                    g.credits AS Credits,p.id AS ProposalId,
                    COALESCE(p.opens_at,g.selection_start_date) AS SelectionStartDate,
                    COALESCE(p.closes_at,g.selection_end_date) AS SelectionEndDate
                FROM elective_groups g LEFT JOIN elective_proposals p
                  ON p.published_group_id=g.elective_group_id AND p.college_id=g.college_id
                WHERE g.college_id=@collegeId AND g.deleted_at IS NULL
                """, new { collegeId });
            var byId = fields.ToDictionary(row => row.ElectiveGroupId);
            foreach (var group in groups)
            {
                if (!byId.TryGetValue(group.ElectiveGroupId, out var extra)) continue;
                group.ElectiveType = extra.ElectiveType;
                group.Credits = extra.Credits;
                group.SelectionStartDate = extra.SelectionStartDate;
                group.SelectionEndDate = extra.SelectionEndDate;
                group.ProposalId = extra.ProposalId;
            }
            return groups;
        }

        // ============================================================
        // CREATE ELECTIVE GROUP
        // SP: sp_elective_group_create
        // ============================================================

        public async Task<long> CreateAsync(
            long collegeId,
            CreateElectiveGroupDto request,
            long createdBy)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            var parameters = new
            {
                p_college_id = collegeId,
                p_group_code = request.GroupCode,
                p_group_name = request.GroupName,
                p_description = request.Description,
                p_course_id = request.CourseId,
                p_branch_id = request.BranchId,
                p_semester_id = request.SemesterId,
                p_academic_year_id = request.AcademicYearId,
                p_min_selections = request.MinSelections,
                p_max_selections = request.MaxSelections,
                p_created_by = createdBy
            };

            _logger.LogInformation(
                "Creating elective group. CollegeId={CollegeId}, GroupCode={GroupCode}",
                collegeId,
                request.GroupCode);

            await using var tx = await connection.BeginTransactionAsync();
            var result = await connection.QuerySingleAsync<long>(
                "sp_elective_group_create",
                parameters, tx, commandType: CommandType.StoredProcedure);
            await SaveFields(connection, tx, collegeId, result, request, createdBy);
            await tx.CommitAsync();
            return result;
        }

        // ============================================================
        // GET GROUP SUBJECTS
        // SP: sp_elective_group_subjects_get
        // ============================================================

        public async Task<IEnumerable<ElectiveGroupSubjectResponseDto>> GetSubjectsAsync(
            long collegeId,
            long electiveGroupId)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            var parameters = new
            {
                p_college_id = collegeId,
                p_elective_group_id = electiveGroupId
            };

            _logger.LogInformation(
                "Getting elective group subjects. " +
                "CollegeId={CollegeId}, ElectiveGroupId={ElectiveGroupId}",
                collegeId,
                electiveGroupId);

            return await connection.QueryAsync<ElectiveGroupSubjectResponseDto>(
                "sp_elective_group_subjects_get",
                parameters,
                commandType: CommandType.StoredProcedure);
        }

        // ============================================================
        // ADD SUBJECTS TO GROUP
        // SP: sp_elective_group_subjects_add
        // ============================================================

        internal static async Task GuardLegacySelection(MySqlConnection db, long collegeId, long selectionId)
        {
            if (await db.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT 1 FROM student_elective_selections s
                    JOIN elective_proposals p ON p.published_group_id=s.elective_group_id
                    WHERE s.selection_id=@selectionId AND p.college_id=@collegeId)
                """, new { collegeId, selectionId }))
                throw new ContractException(409, "GROUP_PUBLISHED", "The HOD has already published this allocation.");
        }

        private static async Task LockGroup(MySqlConnection db, MySqlTransaction tx, long collegeId, long groupId)
        {
            var group = await db.QuerySingleOrDefaultAsync<long?>("""
                SELECT elective_group_id FROM elective_groups
                WHERE college_id=@collegeId AND elective_group_id=@groupId AND deleted_at IS NULL FOR UPDATE
                """, new { collegeId, groupId }, tx);
            if (group == null)
                throw new ContractException(404, "GROUP_MISSING", "Elective group not found.");
            if (await db.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT 1 FROM elective_proposals WHERE college_id=@collegeId AND published_group_id=@groupId)
                """, new { collegeId, groupId }, tx))
                throw new ContractException(409, "GROUP_PUBLISHED", "Published groups are managed through the HOD proposal.");
        }

        private static async Task SaveFields(MySqlConnection db, MySqlTransaction tx, long collegeId,
            long groupId, CreateElectiveGroupDto input, long actorId)
        {
            var args = new DynamicParameters(input);
            args.Add("collegeId", collegeId);
            args.Add("groupId", groupId);
            args.Add("actorId", actorId);
            if (!await db.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT 1 FROM courses c
                    JOIN branches b ON b.course_id=c.course_id AND b.branch_id=@BranchId AND b.deleted_at IS NULL
                    JOIN semesters m ON m.branch_id=b.branch_id AND m.course_id=c.course_id AND m.semester_id=@SemesterId
                    JOIN academicyears y ON y.academic_year_id=@AcademicYearId AND y.college_id=c.college_id AND y.deleted_at IS NULL
                    WHERE c.course_id=@CourseId AND c.college_id=@collegeId AND c.deleted_at IS NULL
                      AND (m.academic_year_id IS NULL OR m.academic_year_id=y.academic_year_id))
                """, args, tx))
                throw new ContractException(400, "GROUP_SCOPE", "Check the course, branch, semester and academic year.");
            try
            {
                await db.ExecuteAsync("""
                    UPDATE elective_groups SET group_code=@GroupCode,group_name=@GroupName,description=@Description,
                        course_id=@CourseId,branch_id=@BranchId,semester_id=@SemesterId,academic_year_id=@AcademicYearId,
                        min_selections=@MinSelections,max_selections=@MaxSelections,elective_type=@ElectiveType,
                        credits=@Credits,selection_start_date=@SelectionStartDate,selection_end_date=@SelectionEndDate,
                        status=@Status,updated_at=UTC_TIMESTAMP(),updated_by=@actorId
                    WHERE college_id=@collegeId AND elective_group_id=@groupId AND deleted_at IS NULL
                    """, args, tx);
            }
            catch (MySqlException ex) when (ex.Number == 1062)
            {
                throw new ContractException(409, "GROUP_CODE", "Elective group code already exists.");
            }
        }

        public async Task UpdateAsync(long collegeId, long groupId, CreateElectiveGroupDto request, long actorId)
        {
            await using var db = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);
            await using var tx = await db.BeginTransactionAsync();
            await LockGroup(db, tx, collegeId, groupId);
            if (await db.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT 1 FROM elective_groups g
                    WHERE g.college_id=@collegeId AND g.elective_group_id=@groupId
                    AND (NOT (g.course_id <=> @CourseId AND g.branch_id <=> @BranchId
                        AND g.semester_id <=> @SemesterId AND g.academic_year_id <=> @AcademicYearId)
                        OR COALESCE(g.elective_type,'Elective')<>@ElectiveType)
                    AND (EXISTS(SELECT 1 FROM elective_group_subjects WHERE elective_group_id=@groupId)
                      OR EXISTS(SELECT 1 FROM student_elective_selections WHERE elective_group_id=@groupId)))
                """, new { collegeId, groupId, request.CourseId, request.BranchId, request.SemesterId,
                    request.AcademicYearId, request.ElectiveType }, tx))
                throw new ContractException(409, "GROUP_MAPPING", "Linked groups must retain their academic mapping and classification.");
            await SaveFields(db, tx, collegeId, groupId, request, actorId);
            await tx.CommitAsync();
        }

        public async Task DeleteAsync(long collegeId, long groupId, long actorId)
        {
            await using var db = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);
            await using var tx = await db.BeginTransactionAsync();
            await LockGroup(db, tx, collegeId, groupId);
            var changed = await db.ExecuteAsync("""
                UPDATE elective_groups SET status=0,deleted_at=UTC_TIMESTAMP(),deleted_by=@actorId
                WHERE college_id=@collegeId AND elective_group_id=@groupId AND deleted_at IS NULL
                  AND NOT EXISTS(SELECT 1 FROM elective_group_subjects WHERE elective_group_id=@groupId)
                  AND NOT EXISTS(SELECT 1 FROM student_elective_selections WHERE elective_group_id=@groupId)
                  AND NOT EXISTS(SELECT 1 FROM elective_approvals WHERE elective_group_id=@groupId)
                  AND NOT EXISTS(SELECT 1 FROM elective_allocations WHERE elective_group_id=@groupId)
                """, new { collegeId, groupId, actorId }, tx);
            if (changed == 0)
                throw new ContractException(409, "GROUP_IN_USE", "Groups with linked subjects or student activity cannot be deleted.");
            await tx.CommitAsync();
        }

        public async Task AddSubjectsAsync(
            long collegeId,
            long electiveGroupId,
            List<long> subjectIds,
            long createdBy)
        {
            await using var connection = await _tenantConnections.OpenConnectionForCollegeAsync(collegeId);

            await using var tx = await connection.BeginTransactionAsync();
            await LockGroup(connection, tx, collegeId, electiveGroupId);
            var valid = await connection.QueryAsync<long>("""
                SELECT DISTINCT s.subject_id FROM elective_groups g
                JOIN subject_semesters m ON m.course_id=g.course_id AND m.branch_id=g.branch_id
                    AND m.semester_id=g.semester_id AND m.status=1
                JOIN subjects s ON s.subject_id=m.subject_id AND s.college_id=g.college_id
                WHERE g.elective_group_id=@electiveGroupId AND g.college_id=@collegeId AND g.status=1
                    AND s.subject_id IN @subjectIds AND s.status=1 AND s.deleted_at IS NULL
                    AND UPPER(TRIM(s.elective_type))='ELECTIVE'
                    AND COALESCE(g.elective_type,'Elective')='Elective'
                """, new { collegeId, electiveGroupId, subjectIds }, tx);
            if (subjectIds.Except(valid).Any())
                throw new ContractException(400, "GROUP_SUBJECT", "Choose active electives mapped to this group.");
            var existing = await connection.QueryAsync<long>(
                "SELECT subject_id FROM elective_group_subjects WHERE elective_group_id=@electiveGroupId",
                new { electiveGroupId }, tx);
            var pending = subjectIds.Except(existing).ToArray();
            if (pending.Length == 0) return;
            var jsonSubjectIds = JsonSerializer.Serialize(pending);

            var parameters = new
            {
                p_college_id = collegeId,
                p_elective_group_id = electiveGroupId,
                p_subject_ids = jsonSubjectIds,
                p_created_by = createdBy
            };

            _logger.LogInformation(
                "Adding subjects to elective group. " +
                "CollegeId={CollegeId}, ElectiveGroupId={ElectiveGroupId}",
                collegeId,
                electiveGroupId);

            await connection.QueryAsync(
                "sp_elective_group_subjects_add", parameters, tx, commandType: CommandType.StoredProcedure);
            await tx.CommitAsync();
        }
    }
}