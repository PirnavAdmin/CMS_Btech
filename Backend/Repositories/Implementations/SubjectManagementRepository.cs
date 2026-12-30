using System.Data;
using BTech.DTOs.Subjects;
using Dapper;
using MySqlConnector;
using BTech.Services;
namespace BTech.Repositories.Implementations;

public sealed class SubjectManagementRepository
{
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    private readonly IHttpContextAccessor _accessor;
    public SubjectManagementRepository(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections, IHttpContextAccessor accessor)
    {
        _tenantConnections = tenantConnections;
        _accessor = accessor;
    }
    private long? Scope(long? requested = null) => CollegeDataScope.Resolve(_accessor.HttpContext!, requested);
    private async Task CheckWrite(MySqlConnection c, long id, CancellationToken ct)
    {
        var scope = Scope();
        if (id <= 0 || !scope.HasValue) return;
        var owners = (await c.QueryAsync<long>(new CommandDefinition("""
            SELECT DISTINCT c.college_id
            FROM vw_sm_subject_mappings m
            JOIN courses c ON c.course_id=m.course_id
            WHERE m.subject_id=@id AND c.college_id IS NOT NULL
            """, new { id }, cancellationToken: ct))).ToList();
        if (!owners.Contains(scope.Value)) throw new ContractException(404, "RECORD_NOT_FOUND", "Subject not found.");
        if (owners.Any(x => x != scope.Value)) throw new ContractException(403, "SHARED_SUBJECT_REQUIRES_SUPER_ADMIN", "Only Super Admin can change a subject shared by multiple colleges.");
    }
    private MySqlConnection Connection() => _tenantConnections.CreateConnection();
    private static CommandDefinition Command(string name, object args, CancellationToken ct) =>
        new(name, args, commandType: CommandType.StoredProcedure, cancellationToken: ct);
    private static Dictionary<string, object?> Row(object value) =>
        ((IDictionary<string, object>)value).ToDictionary(x => x.Key, x => (object?)x.Value);
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static string? NormalizeElectiveType(string? value) => Clean(value)?.ToLowerInvariant() switch
    {
        "elective" => "Elective",
        "non-elective" or "core subject" => "Core Subject",
        _ => null
    };

    public async Task<List<Dictionary<string, object?>>> ListAsync(SubjectSearchRequest r, long? id, int? level, CancellationToken ct)
    {
        r.CollegeId = Scope(r.CollegeId);
        await using var c = Connection();
        using var results = await c.QueryMultipleAsync(Command("sp_sm_subject_list", new
        {
            p_id = id,
            p_search = Clean(r.Search),
            p_college_id = r.CollegeId,
            p_academic_year_id = r.AcademicYearId,
            p_course_id = r.CourseId,
            p_branch_id = r.BranchId,
            p_semester_id = r.SemesterId,
            p_level = level,
            p_subject_type = Clean(r.SubjectType),
            p_elective_type = NormalizeElectiveType(r.ElectiveType),
            p_status = SubjectStatusConverter.Parse(r.Status)
        }, ct));
        var rows = (await results.ReadAsync()).Select(x => Row((object)x)).ToList();
        var mappings = (await results.ReadAsync()).Select(x => Row((object)x))
            .GroupBy(x => Convert.ToInt64(x["subjectId"]))
            .ToDictionary(g => g.Key, g => g.ToList());
        var teachingDepartmentIds = rows.Select(row => row.GetValueOrDefault("teaching_department_id"))
            .Where(value => value is not null and not DBNull).Select(value => Convert.ToInt64(value)).Distinct().ToArray();
        var teachingDepartments = teachingDepartmentIds.Length == 0
            ? new Dictionary<long, string>()
            : (await c.QueryAsync<(long Id, string Name)>(new CommandDefinition(
                "SELECT department_id, department_name FROM departments WHERE department_id IN @teachingDepartmentIds",
                new { teachingDepartmentIds }, cancellationToken: ct))).ToDictionary(row => row.Id, row => row.Name);
        foreach (var row in rows)
        {
            var subjectId = Convert.ToInt64(row["subjectId"]);
            row["mappings"] = mappings.TryGetValue(subjectId, out var items) ? items : new();
            var activeMappings = mappings.TryGetValue(subjectId, out items)
                ? items.Where(item => item.GetValueOrDefault("status") is not null and not DBNull
                    && Convert.ToInt32(item["status"]) == 1).ToList()
                : new List<Dictionary<string, object?>>();
            row["applicableBranchCount"] = activeMappings.Count;
            row["applicableBranches"] = activeMappings.Select(item => new
            {
                branchId = item.GetValueOrDefault("branchId"),
                branchName = item.GetValueOrDefault("branch"),
                courseId = item.GetValueOrDefault("courseId"),
                semesterId = item.GetValueOrDefault("semesterId"),
                academicYearId = item.GetValueOrDefault("academicYearId"),
                semesterNumber = item.GetValueOrDefault("semesterNumber")
            }).ToArray();
            if (row.TryGetValue("teaching_department_id", out var departmentId) && departmentId is not null and not DBNull)
            {
                row["isCommonSubject"] = true;
                row["teachingDepartmentId"] = departmentId;
                row["teachingDepartment"] = teachingDepartments.GetValueOrDefault(Convert.ToInt64(departmentId));
            }
            var semester = Convert.ToInt32(row["semesterNumber"] ?? 0);
            var year = (semester + 1) / 2;
            row["academicLevel"] = year == 0 ? null : $"{year}{(year == 1 ? "st" : year == 2 ? "nd" : year == 3 ? "rd" : "th")} Year";
        }
        return rows;
    }

    public async Task<long> CreateCommonAsync(CreateCommonSubjectRequest request, long actor, CancellationToken ct)
    {
        var collegeId = Scope(request.CollegeId)!.Value;
        var departmentIds = request.DepartmentIds ?? [];
        var semesterIds = request.SemesterIds ?? [];
        var byDepartment = departmentIds.Length > 0;

        await using var connection = Connection();
        await connection.OpenAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);

        var departmentId = await connection.ExecuteScalarAsync<long?>(new CommandDefinition("""
            SELECT department_id FROM departments
            WHERE department_id=@TeachingDepartmentId AND college_id=@collegeId
              AND department_type='NON_COURSE' AND unit_type='COMMON_TEACHING' AND status=1 AND deleted_at IS NULL
            FOR SHARE
            """, new { request.TeachingDepartmentId, collegeId }, transaction, cancellationToken: ct));
        if (!departmentId.HasValue)
            throw new ArgumentException("Select an active Common Teaching department in this college.", "teachingDepartmentId");

        var mappings = (await connection.QueryAsync<CommonSubjectMapping>(new CommandDefinition("""
            SELECT s.semester_id AS SemesterId, s.course_id AS CourseId, s.branch_id AS BranchId,
                   d.department_id AS DepartmentId
            FROM semesters s
            JOIN courses c ON c.course_id=s.course_id AND c.college_id=@collegeId AND c.status=1 AND c.deleted_at IS NULL
            JOIN branches b ON b.branch_id=s.branch_id AND b.course_id=c.course_id AND b.status=1 AND b.deleted_at IS NULL
            JOIN academicyears y ON y.academic_year_id=s.academic_year_id AND y.college_id=c.college_id AND y.deleted_at IS NULL AND y.status=1 AND y.is_archived=0
            LEFT JOIN departments d ON d.department_id=COALESCE(b.department_id,c.department_id)
            WHERE s.academic_year_id=@AcademicYearId
              AND s.semester_number=@SemesterNumber AND s.status=1 AND s.is_archived=0
              AND (@CourseId IS NULL OR s.course_id=@CourseId)
              AND ((@byDepartment=1 AND d.department_id IN @departmentIds)
                   OR (@byDepartment=0 AND s.semester_id IN @semesterIds))
              AND (COALESCE(b.department_id,c.department_id) IS NULL OR
                   (d.college_id=c.college_id AND d.department_type='COURSE' AND d.status=1 AND d.deleted_at IS NULL))
            ORDER BY s.course_id,s.branch_id,s.semester_id
            FOR SHARE
            """, new { byDepartment, departmentIds, semesterIds, collegeId, request.AcademicYearId, request.SemesterNumber, request.CourseId },
            transaction, cancellationToken: ct))).ToArray();

        if (byDepartment)
        {
            var coveredDepartments = mappings.Select(mapping => mapping.DepartmentId).ToHashSet();
            var missingDepartments = departmentIds.Where(id => !coveredDepartments.Contains(id)).ToArray();
            if (missingDepartments.Length > 0)
                throw new ArgumentException(
                    $"No active branch semester matches these department IDs in the selected scope: {string.Join(", ", missingDepartments)}.",
                    "departmentIds");
        }
        else if (mappings.Length == 0 || mappings.Length != semesterIds.Length)
        {
            throw new ArgumentException("Choose active semesters for the selected college, academic year and semester number.", "semesterIds");
        }

        if (mappings.Select(m => m.BranchId).Distinct().Count() != mappings.Length)
            throw new ArgumentException("Each applicable branch must have exactly one active semester for the selected academic year and semester number.",
                byDepartment ? "departmentIds" : "semesterIds");

        var duplicate = await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS(
                SELECT 1 FROM subjects sub
                WHERE sub.subject_code=@code AND (sub.college_id=@collegeId OR
                    (sub.college_id IS NULL AND EXISTS (
                        SELECT 1 FROM vw_sm_subject_mappings m
                        JOIN courses c ON c.course_id=m.course_id
                        WHERE m.subject_id=sub.subject_id AND c.college_id=@collegeId))))
            """, new { code = request.NormalizedSubjectCode, collegeId }, transaction, cancellationToken: ct));
        if (duplicate)
            throw new ContractException(409, "SUBJECT_CODE_EXISTS", "This subject code already exists in the selected college.");

        var id = await connection.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO subjects (college_id, teaching_department_id, subject_code, subject_name, credits, subject_type,
                description, status, elective_type, lecture_hours, tutorial_hours, practical_hours,
                internal_marks, external_marks, primary_semester_id, created_by, updated_by)
            VALUES (@collegeId, @departmentId, @NormalizedSubjectCode, @NormalizedSubjectName, @credits, @type,
                @description, @status, @elective, @lecture, @tutorial, @practical,
                @internalMarks, @externalMarks, @primarySemesterId, @actor, @actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            collegeId,
            departmentId,
            request.NormalizedSubjectCode,
            request.NormalizedSubjectName,
            credits = request.Credits ?? 0,
            type = Clean(request.SubjectType),
            description = Clean(request.Description),
            status = request.Status ?? 1,
            elective = NormalizeElectiveType(request.ElectiveType) ?? "Core Subject",
            lecture = request.LectureHours ?? 0,
            tutorial = request.TutorialHours ?? 0,
            practical = request.PracticalHours ?? 0,
            internalMarks = request.InternalMarks ?? 0,
            externalMarks = request.ExternalMarks ?? 0,
            primarySemesterId = mappings[0].SemesterId,
            actor
        }, transaction, cancellationToken: ct));

        foreach (var mapping in mappings)
        {
            await connection.ExecuteAsync(new CommandDefinition("""
                INSERT INTO subject_course_branches (subject_id, course_id, branch_id, status, created_by, updated_by)
                VALUES (@id, @CourseId, @BranchId, 1, @actor, @actor);
                INSERT INTO subject_semesters (subject_id, course_id, branch_id, semester_id, status, created_by, updated_by)
                VALUES (@id, @CourseId, @BranchId, @SemesterId, 1, @actor, @actor);
                INSERT INTO subject_semester_assignments (subject_id, semester_id, status, created_by, updated_by)
                VALUES (@id, @SemesterId, 1, @actor, @actor);
                """, new { id, actor, mapping.CourseId, mapping.BranchId, mapping.SemesterId }, transaction, cancellationToken: ct));
        }

        await transaction.CommitAsync(ct);
        return id;
    }

    public async Task UpdateCommonMappingsAsync(long subjectId, UpdateCommonSubjectMappingsRequest request, long actor, CancellationToken ct)
    {
        var collegeId = Scope(request.CollegeId)!.Value;
        await using var connection = Connection();
        await connection.OpenAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);

        var subject = await connection.QuerySingleOrDefaultAsync<CommonMappingScope>(new CommandDefinition("""
            SELECT sub.teaching_department_id AS TeachingDepartmentId, sub.primary_semester_id AS PrimarySemesterId,
                   sem.course_id AS CourseId, sem.academic_year_id AS AcademicYearId, sem.semester_number AS SemesterNumber
            FROM subjects sub
            JOIN subject_semester_assignments assignment ON assignment.subject_id=sub.subject_id AND assignment.status=1
            JOIN semesters sem ON sem.semester_id=assignment.semester_id
            JOIN courses c ON c.course_id=sem.course_id AND c.college_id=@collegeId
            WHERE sub.subject_id=@subjectId AND sub.teaching_department_id IS NOT NULL AND sub.deleted_at IS NULL
            ORDER BY (sem.semester_id=sub.primary_semester_id) DESC, sem.semester_id LIMIT 1 FOR UPDATE
            """, new { subjectId, collegeId }, transaction, cancellationToken: ct));
        if (subject is null)
            throw new ContractException(404, "RECORD_NOT_FOUND", "Common subject not found in the selected college.");
        if (subject.CourseId != request.CourseId || subject.AcademicYearId != request.AcademicYearId || subject.SemesterNumber != request.SemesterNumber)
            throw new ArgumentException("The academic year, course and semester context of a common subject cannot be changed while editing its mappings.", "semesterIds");

        var candidateMappings = (await connection.QueryAsync<CommonSubjectMapping>(new CommandDefinition("""
            SELECT sem.semester_id AS SemesterId, sem.course_id AS CourseId, sem.branch_id AS BranchId,
                   d.department_id AS DepartmentId
            FROM semesters sem
            JOIN courses c ON c.course_id=sem.course_id AND c.college_id=@collegeId AND c.status=1 AND c.deleted_at IS NULL
            JOIN branches b ON b.branch_id=sem.branch_id AND b.course_id=c.course_id AND b.status=1 AND b.deleted_at IS NULL
            JOIN academicyears y ON y.academic_year_id=sem.academic_year_id AND y.college_id=c.college_id AND y.status=1 AND y.deleted_at IS NULL AND y.is_archived=0
            LEFT JOIN departments d ON d.department_id=COALESCE(b.department_id,c.department_id)
            WHERE sem.semester_id IN @semesterIds AND sem.academic_year_id=@academicYearId AND sem.course_id=@courseId
              AND sem.semester_number=@semesterNumber AND sem.status=1 AND sem.is_archived=0
              AND (COALESCE(b.department_id,c.department_id) IS NULL OR
                   (d.college_id=c.college_id AND d.department_type='COURSE' AND d.status=1 AND d.deleted_at IS NULL))
            ORDER BY sem.branch_id,sem.semester_id
            FOR SHARE
            """, new { semesterIds = request.SemesterIds, collegeId, academicYearId = request.AcademicYearId, courseId = request.CourseId, semesterNumber = request.SemesterNumber }, transaction, cancellationToken: ct))).ToArray();
        if (candidateMappings.Length != request.SemesterIds.Length || candidateMappings.Select(mapping => mapping.BranchId).Distinct().Count() != candidateMappings.Length)
            throw new ArgumentException("Choose exactly one active semester for each applicable branch or degree group in this academic scope.", "semesterIds");

        var currentSemesterIds = (await connection.QueryAsync<long>(new CommandDefinition("""
            SELECT assignment.semester_id FROM subject_semester_assignments assignment
            JOIN semesters sem ON sem.semester_id=assignment.semester_id
            WHERE assignment.subject_id=@subjectId AND assignment.status=1 AND sem.course_id=@courseId
              AND sem.academic_year_id=@academicYearId AND sem.semester_number=@semesterNumber
            FOR UPDATE
            """, new { subjectId, courseId = request.CourseId, academicYearId = request.AcademicYearId, semesterNumber = request.SemesterNumber }, transaction, cancellationToken: ct))).ToHashSet();
        var targetSemesterIds = candidateMappings.Select(mapping => mapping.SemesterId).ToHashSet();
        var removed = currentSemesterIds.Except(targetSemesterIds).ToArray();
        var added = candidateMappings.Where(mapping => !currentSemesterIds.Contains(mapping.SemesterId)).ToArray();

        if (removed.Length > 0 && await connection.ExecuteScalarAsync<bool>(new CommandDefinition(
                "SELECT EXISTS(SELECT 1 FROM vw_sm_subject_dependencies WHERE subject_id=@subjectId AND total_count>0)",
                new { subjectId }, transaction, cancellationToken: ct)))
            throw new ContractException(409, "SUBJECT_MAPPING_HAS_DEPENDENCIES", "This common subject has academic records. Its branch/group mappings cannot be removed; preserve the mappings or resolve dependent records first.");

        if (removed.Length > 0)
        {
            await connection.ExecuteAsync(new CommandDefinition("""
                UPDATE subject_semesters SET status=0,updated_by=@actor,updated_at=CURRENT_TIMESTAMP
                WHERE subject_id=@subjectId AND semester_id IN @removed;
                UPDATE subject_semester_assignments SET status=0,updated_by=@actor,updated_at=CURRENT_TIMESTAMP
                WHERE subject_id=@subjectId AND semester_id IN @removed;
                """, new { subjectId, actor, removed }, transaction, cancellationToken: ct));
        }
        foreach (var mapping in added)
        {
            await connection.ExecuteAsync(new CommandDefinition("""
                INSERT INTO subject_course_branches(subject_id,course_id,branch_id,status,created_by,updated_by)
                VALUES(@subjectId,@CourseId,@BranchId,1,@actor,@actor)
                ON DUPLICATE KEY UPDATE status=1,updated_by=@actor,updated_at=CURRENT_TIMESTAMP;
                INSERT INTO subject_semesters(subject_id,course_id,branch_id,semester_id,status,created_by,updated_by)
                VALUES(@subjectId,@CourseId,@BranchId,@SemesterId,1,@actor,@actor)
                ON DUPLICATE KEY UPDATE status=1,updated_by=@actor,updated_at=CURRENT_TIMESTAMP;
                INSERT INTO subject_semester_assignments(subject_id,semester_id,status,created_by,updated_by)
                VALUES(@subjectId,@SemesterId,1,@actor,@actor)
                ON DUPLICATE KEY UPDATE status=1,updated_by=@actor,updated_at=CURRENT_TIMESTAMP;
                """, new { subjectId, actor, mapping.CourseId, mapping.BranchId, mapping.SemesterId }, transaction, cancellationToken: ct));
        }
        if (!targetSemesterIds.Contains(subject.PrimarySemesterId))
            await connection.ExecuteAsync(new CommandDefinition("UPDATE subjects SET primary_semester_id=@semesterId,updated_by=@actor,updated_at=CURRENT_TIMESTAMP WHERE subject_id=@subjectId", new { semesterId = candidateMappings[0].SemesterId, actor, subjectId }, transaction, cancellationToken: ct));

        if (removed.Length > 0)
            await connection.ExecuteAsync(new CommandDefinition("""
                UPDATE subject_course_branches cb SET cb.status=0,cb.updated_by=@actor,cb.updated_at=CURRENT_TIMESTAMP
                WHERE cb.subject_id=@subjectId AND cb.status=1
                  AND NOT EXISTS(SELECT 1 FROM vw_sm_subject_mappings m WHERE m.subject_id=@subjectId
                    AND m.course_id=cb.course_id AND m.branch_id=cb.branch_id AND m.mapping_status=1)
                """, new { subjectId, actor }, transaction, cancellationToken: ct));

        await transaction.CommitAsync(ct);
    }

    private sealed class CommonSubjectMapping
    {
        public long SemesterId { get; set; }
        public long CourseId { get; set; }
        public long BranchId { get; set; }
        public long? DepartmentId { get; set; }
    }

    private sealed class CommonMappingScope
    {
        public long TeachingDepartmentId { get; set; }
        public long PrimarySemesterId { get; set; }
        public long CourseId { get; set; }
        public long AcademicYearId { get; set; }
        public int SemesterNumber { get; set; }
    }

    public async Task<long> SaveAsync(long id, SubjectWriteRequestBase r, long? actor, CancellationToken ct)
    {
        await using var c = Connection();
        await CheckWrite(c, id, ct);
        if (id > 0 && await c.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS (
                SELECT 1 FROM subjects sub
                LEFT JOIN semesters s ON s.semester_id=sub.primary_semester_id
                WHERE sub.subject_id=@id AND sub.teaching_department_id IS NOT NULL
                  AND NOT (s.semester_id <=> @SemesterId AND s.course_id <=> @CourseId
                       AND s.branch_id <=> @BranchId AND (@AcademicYearId IS NULL OR s.academic_year_id <=> @AcademicYearId)))
            """, new { id, r.SemesterId, r.CourseId, r.BranchId, r.AcademicYearId }, cancellationToken: ct)))
            throw new ArgumentException("The academic placement of a common subject cannot be changed from the single subject editor.", "semesterId");

        var savedId = await c.ExecuteScalarAsync<long>(Command("sp_sm_subject_save", new
        {
            p_id = id,
            p_code = r.NormalizedSubjectCode,
            p_name = r.NormalizedSubjectName,
            p_year = r.AcademicYearId,
            p_course = r.CourseId,
            p_branch = r.BranchId,
            p_semester = r.SemesterId,
            p_credits = r.Credits,
            p_type = r.NormalizedSubjectType,
            p_description = r.NormalizedDescription,
            p_elective = NormalizeElectiveType(r.ElectiveType),
            p_lecture = r.LectureHours,
            p_tutorial = r.TutorialHours,
            p_practical = r.PracticalHours,
            p_internal = r.InternalMarks,
            p_external = r.ExternalMarks,
            p_status = r.Status,
            p_actor = actor,
            p_college = Scope()
        }, ct));
        if (id <= 0 && savedId > 0)
            await c.ExecuteAsync(new CommandDefinition("""
                UPDATE subjects sub JOIN subject_semesters m ON m.subject_id=sub.subject_id
                JOIN courses co ON co.course_id=m.course_id AND co.college_id=@college
                SET sub.college_id=co.college_id
                WHERE sub.subject_id=@savedId AND sub.college_id IS NULL AND UPPER(TRIM(sub.elective_type))='ELECTIVE'
                  AND m.course_id=@CourseId AND m.branch_id=@BranchId AND m.semester_id=@SemesterId
                """, new { savedId, college=Scope(), r.CourseId,r.BranchId,r.SemesterId }, cancellationToken:ct));
        return savedId;
    }
    public async Task StatusAsync(long id, byte status, bool delete, long? actor, CancellationToken ct)
    {
        await using var c = Connection();
        await CheckWrite(c, id, ct);
        await c.ExecuteAsync(Command("sp_sm_subject_status", new { p_id = id, p_status = status, p_delete = delete ? 1 : 0, p_actor = actor }, ct));
    }
    public async Task<List<Dictionary<string, object?>>> DependenciesAsync(long id, CancellationToken ct)
    {
        await using var c = Connection();
        return (await c.QueryAsync(Command("sp_sm_subject_dependencies", new { p_id = id }, ct))).Select(x => Row((object)x)).ToList();
    }
    public async Task<object> LookupsAsync(SubjectSearchRequest r, CancellationToken ct)
    {
        r.CollegeId = Scope(r.CollegeId);
        await using var c = Connection();
        using var sets = await c.QueryMultipleAsync(Command("sp_sm_subject_lookups", new
        { p_college = r.CollegeId, p_year = r.AcademicYearId, p_course = r.CourseId, p_branch = r.BranchId }, ct));
        var years = (await sets.ReadAsync()).Select(x => Row((object)x)).ToList();
        var courses = (await sets.ReadAsync()).Select(x => Row((object)x)).ToList();
        var branches = (await sets.ReadAsync()).Select(x => Row((object)x)).ToList();
        var semesters = (await sets.ReadAsync()).Select(x => Row((object)x)).ToList();
        return new
        {
            years,
            academicYears = years,
            courses,
            branches,
            semesters,
            electiveTypes = new[] { "Elective", "Core Subject" },
            statuses = new[] { "Active", "Inactive" }
        };
    }
}
