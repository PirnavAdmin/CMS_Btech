using System.Data;
using System.Text.Json;
using BTech.DTOs.MarksManagement;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class MarksRepository : IMarksRepository
{
    // Scope mapping to marks DTOs. Other modules' Dapper behavior remains unchanged.
    static MarksRepository()
    {
        Type[] types = [typeof(MarkDto), typeof(BulkMarksResultDto), typeof(BulkMarkErrorDto),
            typeof(MarksSummaryReportDto), typeof(StudentMarksReportDto), typeof(StudentSubjectMarkDto),
            typeof(SubjectMarksReportDto), typeof(MarksApprovalDto), typeof(MarksApprovalHistoryDto),
            typeof(MarksApprovalResultDto), typeof(MarkRemovalDto)];
        foreach (var type in types)
            SqlMapper.SetTypeMap(type, new CustomPropertyTypeMap(type, (t, column) =>
                t.GetProperties().FirstOrDefault(p => string.Equals(p.Name,
                    column.Replace("_", string.Empty), StringComparison.OrdinalIgnoreCase))!));
    }

    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    private readonly ILogger<MarksRepository> _logger;

    public MarksRepository(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections, ILogger<MarksRepository> logger)
    {
        _tenantConnections = tenantConnections;
        _logger = logger;
    }

    private MySqlConnection CreateConnection()
    {
        
        return _tenantConnections.CreateConnection();
    }

    private static CommandDefinition Cmd(string name, object? args = null, MySqlTransaction? tx = null)
        => new(name, args, transaction: tx, commandType: CommandType.StoredProcedure);

    private static string Json(object value) =>
        JsonSerializer.Serialize(value, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });

    // Super Admin is global only when no college was selected in the request.
    // With a selected college, every read/write procedure receives a normal
    // college scope so it cannot leak records from other institutions.
    private static int Scope(long? collegeId, bool superAdmin)
        => superAdmin && !collegeId.HasValue ? 1 : 0;

    public async Task<MarkDto> AddAsync(MarkEntryRequest r, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.QuerySingleAsync<MarkDto>(Cmd("sp_marks_entry_add", new
        {
            p_exam_id = r.ExamId, p_student_id = r.StudentId, p_subject_id = r.SubjectId,
            p_section_id = r.SectionId, p_marks_obtained = r.MarksObtained,
            p_max_marks = r.MaxMarks, p_grade = r.Grade, p_remarks = r.Remarks,
            p_actor_id = actorId, p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
    }

    public async Task<MarkDto> EditAsync(long markId, MarkEditRequest r, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.QuerySingleAsync<MarkDto>(Cmd("sp_marks_entry_update", new
        {
            p_mark_id = markId, p_marks_obtained = r.MarksObtained, p_max_marks = r.MaxMarks,
            p_grade = r.Grade, p_remarks = r.Remarks, p_actor_id = actorId,
            p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
    }

    public async Task<MarkRemovalDto> DeleteAsync(long markId, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        // The procedure owns a transaction and locks the mark before checking its workflow state.
        var result = await c.QuerySingleAsync<MarkRemovalDto>(Cmd("sp_marks_entry_delete", new
        {
            p_mark_id = markId, p_actor_id = actorId, p_college_id = collegeId,
            p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        _logger.LogInformation("Mark removed. MarkId={MarkId}, ActorId={ActorId}, CollegeId={CollegeId}, PreviousStatus={PreviousStatus}, Version={Version}",
            markId, actorId, collegeId, result.PreviousWorkflowStatus, result.VersionNo);
        return result;
    }

    public async Task<IReadOnlyList<MarkDto>> ListAsync(MarkListFilter f, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<MarkDto>(Cmd("sp_marks_list", new
        {
            p_exam_id = f.ExamId, p_student_id = f.StudentId, p_subject_id = f.SubjectId,
            p_section_id = f.SectionId, p_workflow_status = f.WorkflowStatus,
            p_search = f.Search, p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        var marks = rows.AsList();
        foreach (var batch in marks.Chunk(500))
        {
            var submissions = await c.QueryAsync<(long MarkId, DateTime SubmittedAt)>("""
                SELECT mark_id, submitted_at
                FROM marks_approvals
                WHERE mark_id IN @MarkIds AND submitted_at IS NOT NULL
                """, new { MarkIds = batch.Select(mark => mark.MarkId).ToArray() });
            var dates = submissions.ToDictionary(row => row.MarkId, row => DateTime.SpecifyKind(row.SubmittedAt, DateTimeKind.Utc));
            foreach (var mark in batch)
            {
                if (dates.TryGetValue(mark.MarkId, out var submittedAt)) mark.SubmittedAt = submittedAt;
            }
        }
        return marks;
    }

    public async Task<MarkDto?> GetAsync(long markId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.QuerySingleOrDefaultAsync<MarkDto>(Cmd("sp_marks_get", new
        {
            p_mark_id = markId, p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
    }

    public async Task<BulkMarksResultDto> BulkPreviewAsync(BulkUploadPreviewRequest r, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_marks_bulk_preview", new
        {
            p_exam_id = r.ExamId, p_section_id = r.SectionId,
            p_rows_json = Json(r.Rows), p_college_id = collegeId,
            p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        var result = await multi.ReadSingleAsync<BulkMarksResultDto>();
        result.Errors = (await multi.ReadAsync<BulkMarkErrorDto>()).ToList();
        return result;
    }

    public async Task<BulkMarksResultDto> BulkUploadAsync(BulkMarksRequest r, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.OpenAsync();
        await using var tx = await c.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        try
        {
            using var multi = await c.QueryMultipleAsync(Cmd("sp_marks_bulk_upload", new
            {
                p_exam_id = r.ExamId, p_section_id = r.SectionId,
                p_rows_json = Json(r.Rows), p_upsert_drafts = r.UpsertDrafts ? 1 : 0,
                p_actor_id = actorId, p_college_id = collegeId,
                p_is_super_admin = Scope(collegeId, superAdmin)
            }, tx));
            var result = await multi.ReadSingleAsync<BulkMarksResultDto>();
            result.Errors = (await multi.ReadAsync<BulkMarkErrorDto>()).ToList();
            await tx.CommitAsync();
            return result;
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
    }

    public async Task<MarksSummaryReportDto> GetSummaryReportAsync(MarksReportFilter f, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.QuerySingleAsync<MarksSummaryReportDto>(Cmd("sp_marks_report_summary", new
        {
            p_exam_id = f.ExamId, p_section_id = f.SectionId, p_subject_id = f.SubjectId,
            p_student_id = f.StudentId, p_workflow_status = f.WorkflowStatus,
            p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
    }

    public async Task<StudentMarksReportDto> GetStudentReportAsync(MarksReportFilter f, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_marks_report_student", new
        {
            p_exam_id = f.ExamId, p_student_id = f.StudentId, p_college_id = collegeId,
            p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        var header = await multi.ReadSingleOrDefaultAsync<StudentMarksReportDto>()
            ?? throw new KeyNotFoundException("Student marks report not found.");
        header.Subjects = (await multi.ReadAsync<StudentSubjectMarkDto>()).ToList();
        return header;
    }

    public async Task<IReadOnlyList<SubjectMarksReportDto>> GetSubjectReportAsync(MarksReportFilter f, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<SubjectMarksReportDto>(Cmd("sp_marks_report_subject", new
        {
            p_exam_id = f.ExamId, p_section_id = f.SectionId, p_subject_id = f.SubjectId,
            p_workflow_status = f.WorkflowStatus, p_college_id = collegeId,
            p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        return rows.AsList();
    }

    public async Task<MarksApprovalResultDto> SubmitAsync(MarksWorkflowRequest r, long? actorId, long? collegeId, bool superAdmin)
        => await Workflow("sp_marks_submit", r, actorId, collegeId, superAdmin);

    public async Task<MarksApprovalResultDto> ApproveAsync(MarksWorkflowRequest r, long? actorId, long? collegeId, bool superAdmin)
        => await Workflow("sp_marks_approve", r, actorId, collegeId, superAdmin);

    public async Task<MarksApprovalResultDto> RejectAsync(MarksWorkflowRequest r, long? actorId, long? collegeId, bool superAdmin)
        => await Workflow("sp_marks_reject", r, actorId, collegeId, superAdmin);

    private async Task<MarksApprovalResultDto> Workflow(string procedure, MarksWorkflowRequest r, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd(procedure, new
        {
            p_exam_id = r.ExamId, p_mark_ids_json = Json(r.MarkIds), p_section_id = r.SectionId,
            p_subject_id = r.SubjectId, p_remarks = r.Remarks, p_actor_id = actorId,
            p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        var result = await multi.ReadSingleAsync<MarksApprovalResultDto>();
        result.ProcessedMarkIds = (await multi.ReadAsync<long>()).ToList();
        result.Errors = (await multi.ReadAsync<BulkMarkErrorDto>()).ToList();
        if (procedure is "sp_marks_approve" or "sp_marks_submit")
        {
            await c.ExecuteAsync(@"INSERT INTO faculty_module_notifications
                (college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
                SELECT DISTINCT f.college_id,a.faculty_id,'marks','Marks workflow updated',
                       CONCAT('Marks for ',COALESCE(s.subject_name,'your subject'),' require your attention.'),
                       '/faculty-portal/marks','marks',@SubjectId,@Actor
                FROM faculty_subject_allocations a JOIN faculty f ON f.faculty_id=a.faculty_id
                LEFT JOIN subjects s ON s.subject_id=a.subject_id
                WHERE a.subject_id=@SubjectId AND (@SectionId IS NULL OR a.section_id=@SectionId)
                  AND a.status=1 AND f.status=1 AND f.deleted_at IS NULL
                  AND (@CollegeId IS NULL OR f.college_id=@CollegeId);",
                new { SubjectId = r.SubjectId, SectionId = r.SectionId, CollegeId = collegeId, Actor = actorId });
        }
        _logger.LogInformation("Marks workflow committed. Procedure={Procedure}, ActorId={ActorId}, CollegeId={CollegeId}, ExamId={ExamId}, ProcessedCount={ProcessedCount}",
            procedure, actorId, collegeId, r.ExamId, result.ProcessedCount);
        return result;
    }

    public async Task<MarksApprovalResultDto> DecideAsync(long approvalId, MarksApprovalDecisionRequest r, long? actorId, long? collegeId, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_marks_approval_decide", new
        {
            p_approval_id = approvalId, p_decision = r.Status, p_remarks = r.Remarks,
            p_expected_version = r.ExpectedVersion, p_actor_id = actorId,
            p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        var result = await multi.ReadSingleAsync<MarksApprovalResultDto>();
        result.ProcessedMarkIds = (await multi.ReadAsync<long>()).ToList();
        result.Errors = (await multi.ReadAsync<BulkMarkErrorDto>()).ToList();
        _logger.LogInformation("Marks decision committed. ApprovalId={ApprovalId}, Decision={Decision}, ActorId={ActorId}, CollegeId={CollegeId}",
            approvalId, r.Status, actorId, collegeId);
        return result;
    }

    public async Task<IReadOnlyList<MarksApprovalDto>> PendingApprovalsAsync(long examId, long? sectionId, long? subjectId, long? collegeId, bool superAdmin, long? actorId = null)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<MarksApprovalDto>(Cmd("sp_marks_approval_pending_for_actor", new
        {
            p_exam_id = examId, p_section_id = sectionId, p_subject_id = subjectId, p_actor_id = actorId,
            p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        return rows.AsList();
    }

    public async Task<IReadOnlyList<MarksApprovalHistoryDto>> ApprovalHistoryAsync(long markId, long? collegeId, bool superAdmin, long? actorId = null)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<MarksApprovalHistoryDto>(Cmd("sp_marks_approval_history_for_actor", new
        {
            p_mark_id = markId, p_actor_id = actorId, p_college_id = collegeId, p_is_super_admin = Scope(collegeId, superAdmin)
        }));
        return rows.AsList();
    }
}
