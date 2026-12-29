using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/student-portal/materials")]
public sealed class StudentStudyMaterialsController(
    IConfiguration configuration,
    ILogger<StudentStudyMaterialsController> logger) : ControllerBase
{
    // The same scope is used for browsing and for fetching a file directly.
    private const string VisibleMaterials = """
        FROM tf_self_materials m
        JOIN subjects sub ON sub.subject_id=m.subject_id AND sub.college_id=m.college_id
        JOIN faculty f ON f.faculty_id=m.faculty_id AND f.college_id=m.college_id
        JOIN (
            SELECT student_id, section_id, academic_year_id
            FROM student_section_assignments
            WHERE student_id=@StudentId AND status=1 AND removed_at IS NULL
            UNION
            SELECT student_id, section_id, academic_year_id
            FROM student_sections
            WHERE student_id=@StudentId AND is_active=1
        ) sa ON sa.academic_year_id=m.academic_year_id
        JOIN tf_self_material_sections ms ON ms.material_id=m.material_id AND ms.section_id=sa.section_id
        JOIN sections s ON s.section_id=sa.section_id AND s.college_id=m.college_id
        LEFT JOIN academicyears ay ON ay.academic_year_id=m.academic_year_id AND ay.college_id=m.college_id
        LEFT JOIN semesters sem ON sem.semester_id=s.semester_id AND sem.academic_year_id=m.academic_year_id
        WHERE m.college_id=@CollegeId
          AND m.academic_year_id=@AcademicYearId
          AND m.deleted_at IS NULL
          AND (UPPER(TRIM(COALESCE(sub.elective_type,''))) <> 'ELECTIVE' OR EXISTS(
              SELECT 1 FROM vw_elective_live_seats seat WHERE seat.college_id=m.college_id
                AND seat.student_id=@StudentId AND seat.subject_id=m.subject_id
                AND seat.academic_year_id=m.academic_year_id AND seat.semester_id=s.semester_id))
          AND EXISTS (
              SELECT 1
              FROM vw_tf_self_allocations allocation
              WHERE allocation.section_id=ms.section_id
                  AND allocation.college_id=m.college_id AND allocation.faculty_id=m.faculty_id
                  AND allocation.subject_id=m.subject_id AND allocation.academic_year_id=m.academic_year_id
                  AND allocation.campus_id <=> m.campus_id
          )
        """;

    [HttpGet]
    public Task<IActionResult> List(CancellationToken cancellationToken,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50)
        => WithStudent(async (connection, scope) =>
        {
            if (page is < 1 or > 1000000 || pageSize is < 1 or > 100)
                return BadRequest(new { success = false, message = "Enter a valid page and a page size from 1 to 100." });

            var rows = (await connection.QueryAsync<MaterialItem>(new CommandDefinition($"""
                SELECT m.material_id AS MaterialId, m.subject_id AS SubjectId, sub.subject_name AS SubjectName,
                       sub.subject_code AS SubjectCode, m.title AS Title, f.faculty_name AS UploadedBy,
                       m.file_name AS FileName, m.file_type AS FileType, m.file_size AS FileSize,
                       DATE_FORMAT(m.created_at,'%Y-%m-%d') AS UploadedAt,
                       ay.academic_year_name AS AcademicYear, sem.semester_name AS Semester
                {VisibleMaterials}
                ORDER BY m.material_id DESC
                LIMIT @Limit OFFSET @Offset
                """, new
            {
                scope.CollegeId, scope.StudentId, scope.AcademicYearId,
                Limit = pageSize + 1, Offset = (page - 1) * pageSize
            }, cancellationToken: cancellationToken))).AsList();

            var data = rows.Take(pageSize).Select(item => new
            {
                item.MaterialId, item.SubjectId, item.SubjectName, item.SubjectCode, item.Title, item.UploadedBy,
                item.FileName, item.FileType, item.FileSize, item.UploadedAt, item.AcademicYear, item.Semester,
                downloadPath = $"/api/v1/student-portal/materials/{item.MaterialId}/file"
            }).ToArray();
            return Ok(new { success = true, data, pagination = new { page, pageSize, hasMore = rows.Count > pageSize } });
        }, cancellationToken);

    [HttpGet("{id:long:min(1)}/file")]
    public Task<IActionResult> GetFile(long id, CancellationToken cancellationToken)
        => WithStudent(async (connection, scope) =>
        {
            var file = await connection.QuerySingleOrDefaultAsync<MaterialFile>(new CommandDefinition($"""
                SELECT m.file_name AS FileName, m.file_bytes AS Content
                {VisibleMaterials}
                  AND m.material_id=@Id
                """, new { scope.CollegeId, scope.StudentId, scope.AcademicYearId, Id = id },
                cancellationToken: cancellationToken));
            if (file is null)
                return NotFound(new { success = false, message = "This study material is unavailable for your account." });

            Response.Headers["X-Content-Type-Options"] = "nosniff";
            var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
            return File(file.Content, "application/octet-stream", name.Length == 0 ? "study-material" : name);
        }, cancellationToken);

    private async Task<IActionResult> WithStudent(
        Func<MySqlConnection, StudentScope, Task<IActionResult>> action,
        CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return StatusCode(403, new { success = false, message = "An active student role is required." });

        try
        {
            var userId = CollegeDataScope.Actor(HttpContext);
            var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
            await using var connection = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
            await connection.OpenAsync(cancellationToken);
            var scope = await connection.QuerySingleOrDefaultAsync<StudentScope>(new CommandDefinition("""
                SELECT MAX(st.student_id) AS StudentId, MAX(st.academic_year_id) AS AcademicYearId,
                       @CollegeId AS CollegeId
                FROM students st
                JOIN users u ON u.user_id=st.user_id AND u.college_id=st.college_id
                    AND u.status=1 AND u.deleted_at IS NULL
                WHERE st.user_id=@UserId AND st.college_id=@CollegeId
                  AND st.status=1 AND st.deleted_at IS NULL AND st.academic_year_id IS NOT NULL
                  AND (u.academic_year_restricted=0 OR EXISTS (
                      SELECT 1 FROM user_academic_year_access allowed
                      WHERE allowed.user_id=u.user_id AND allowed.college_id=st.college_id
                        AND allowed.academic_year_id=st.academic_year_id
                  ))
                HAVING COUNT(*)=1
                """, new { UserId = userId, CollegeId = collegeId }, cancellationToken: cancellationToken));
            if (scope is null)
                return NotFound(new { success = false, message = "Your login is not linked to one active student record for this academic year." });

            Response.Headers.CacheControl = "no-store";
            return await action(connection, scope);
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (MySqlException ex) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(ex, "Student study materials query failed. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to retrieve study materials." });
        }
    }

    private sealed class StudentScope
    {
        public long StudentId { get; set; }
        public long AcademicYearId { get; set; }
        public long CollegeId { get; set; }
    }

    private sealed class MaterialFile
    {
        public string FileName { get; set; } = "";
        public byte[] Content { get; set; } = [];
    }

    private sealed class MaterialItem
    {
        public long MaterialId { get; set; }
        public long SubjectId { get; set; }
        public string SubjectName { get; set; } = "";
        public string SubjectCode { get; set; } = "";
        public string Title { get; set; } = "";
        public string UploadedBy { get; set; } = "";
        public string FileName { get; set; } = "";
        public string FileType { get; set; } = "";
        public long FileSize { get; set; }
        public string UploadedAt { get; set; } = "";
        public string? AcademicYear { get; set; }
        public string? Semester { get; set; }
    }
}
