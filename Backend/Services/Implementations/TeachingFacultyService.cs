using System.Security.Claims;
using BTech.Middleware;
using BTech.DTOs.TeachingFaculty;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;
using Dapper;
using MySqlConnector;
using Microsoft.AspNetCore.Http;

namespace BTech.Services.Implementations;

public sealed class TeachingFacultyService(ITeachingFacultyRepository repository, IHttpContextAccessor accessor) : ITeachingFacultyService
{
    private HttpContext HttpContext => accessor.HttpContext ?? throw new InvalidOperationException("HTTP context is missing.");
    private ClaimsPrincipal User => HttpContext.User;
    private CancellationToken Cancellation => HttpContext.RequestAborted;
    private static TeachingFacultyResult Ok(object body) => new(200, body);
    private static TeachingFacultyResult BadRequest(object body) => new(400, body);
    private static TeachingFacultyResult StatusCode(int code, object body) => new(code, body);
    private static TeachingFacultyResult Forbid() => new(403, new { success=false, message="An active teaching faculty account is required." });
    private TeachingFacultyScope? GetScope()
    {
        if (HttpContext.Items[ModulePermissionMiddleware.ActiveRolesItem] is not HashSet<string> roles ||
            !roles.Contains("FACULTY") || roles.Contains("NON_TEACHING") || roles.Contains("STUDENT") ||
            roles.Contains("SUPER_ADMIN") || roles.Contains("COLLEGE_ADMIN")) return null;
        if (!long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var userId) || userId <= 0 ||
            HttpContext.Items[ModulePermissionMiddleware.CurrentCollegeItem] is not long collegeId || collegeId <= 0) return null;
        return new TeachingFacultyScope(userId, collegeId);
    }
    private async Task<TeachingFacultyResult> Run(string procedure, Func<DynamicParameters, Task<TeachingFacultyResult>> operation, object? values = null)
    {
        var scope = GetScope();
        if (scope is null) return Forbid();
        var args = new DynamicParameters(values);
        args.Add("p_user", scope.UserId);
        args.Add("p_college", scope.CollegeId);
        try { return await operation(args); }
        catch (MySqlException ex) when (ex.Number == 1644)
        {
            var (status, message) = ex.Message switch
            {
                "TF_FORBIDDEN" => (403, "Faculty account or selected campus is not authorized."),
                "TF_NOT_FOUND" => (404, "The requested record was not found in your teaching workspace."),
                "TF_CONFLICT" => (409, "The requested change is no longer permitted."),
                "TF_INVALID" => (400, "Invalid subject, section, file or request details."),
                _ => (400, "The teaching faculty request could not be completed.")
            };
            return StatusCode(status, new { success = false, message });
        }
    }
    private Task<TeachingFacultyResult> Read(string procedure, object? values = null) => Run(procedure, async args => Ok(new { success=true, data=await repository.ListAsync<dynamic>(procedure,args,Cancellation) }), values);
    private Task<TeachingFacultyResult> Write(string procedure, object? values = null) => Run(procedure, async args => { await repository.ExecuteAsync(procedure,args,Cancellation); return Ok(new { success=true }); }, values);
    public Task<TeachingFacultyResult> Identity() => Run("sp_tf_self_identity", async args => Ok(new { success = true, data = await repository.SingleAsync<dynamic>("sp_tf_self_identity",args,Cancellation) }));
    public Task<TeachingFacultyResult> Allocations(long? campusId, long? academicYearId) => Read("sp_tf_self_allocations",new { p_campus=campusId,p_year=academicYearId });
    public Task<TeachingFacultyResult> Students(long? campusId, long? academicYearId, long? sectionId) => Read("sp_tf_self_students",new { p_campus=campusId,p_year=academicYearId,p_section=sectionId });
    public Task<TeachingFacultyResult> Timetable(long? campusId,long? academicYearId,DateOnly? date) => Read("sp_tf_self_timetable",new { p_campus=campusId,p_year=academicYearId,p_date=(date ?? DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5.5))).ToDateTime(TimeOnly.MinValue) });
    public Task<TeachingFacultyResult> Attendance(DateOnly? fromDate,DateOnly? toDate)
    {
        var end = toDate ?? DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5.5));
        var start = fromDate ?? end.AddDays(-30);
        if (start>end || end.DayNumber-start.DayNumber>366) return Task.FromResult<TeachingFacultyResult>(BadRequest(new { success=false,message="Choose a date range of at most 367 days." }));
        return Read("sp_tf_self_attendance",new { p_from=start.ToDateTime(TimeOnly.MinValue),p_to=end.ToDateTime(TimeOnly.MinValue) });
    }
    public Task<TeachingFacultyResult> Documents() => Read("sp_tf_self_documents");
    public Task<TeachingFacultyResult> Notifications() => Read("sp_tf_self_notifications");
    public Task<TeachingFacultyResult> MarkRead(long id) => Write("sp_tf_self_notification_read",new { p_id=id });
    public Task<TeachingFacultyResult> MarkAllRead() => Write("sp_tf_self_notification_read",new { p_id=(long?)null });
    public Task<TeachingFacultyResult> CancelLeave(long id) => Write("sp_tf_self_leave_cancel",new { p_id=id });

    public Task<TeachingFacultyResult> Dashboard(long? campusId,long? academicYearId,DateOnly? date) => Run("sp_tf_self_dashboard",async args =>Ok(new {success=true,data=await repository.SingleAsync<dynamic>("sp_tf_self_dashboard",args,Cancellation)}),new {p_campus=campusId,p_year=academicYearId,p_date=(date??DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5.5))).ToDateTime(TimeOnly.MinValue)});
    public Task<TeachingFacultyResult> Electives(long? campusId,long? academicYearId) => Read("sp_tf_self_electives",new {p_campus=campusId,p_year=academicYearId});
    public Task<TeachingFacultyResult> Exams(long? campusId,long? academicYearId) => Read("sp_tf_self_exams",new {p_campus=campusId,p_year=academicYearId});
    public Task<TeachingFacultyResult> ExamSchedules(long? campusId,long? academicYearId) => Read("sp_tf_self_exam_schedules",new {p_campus=campusId,p_year=academicYearId});
    public Task<TeachingFacultyResult> Meetings() => Read("sp_tf_self_meetings");

    public Task<TeachingFacultyResult> Respond(long id,MeetingResponse request) => Write("sp_tf_self_meeting_response",new {p_id=id,p_status=request.Status?.Trim().ToUpperInvariant()});
    public Task<TeachingFacultyResult> Events(long? campusId,long? academicYearId) => Read("sp_tf_self_events",new {p_campus=campusId,p_year=academicYearId});
    public Task<TeachingFacultyResult> Placements(long? campusId,long? academicYearId) => Read("sp_tf_self_placements",new {p_campus=campusId,p_year=academicYearId});

    public Task<TeachingFacultyResult> Materials(long? campusId,long? academicYearId) => Run("sp_tf_self_materials",async args => {
        var rows = (await repository.ListAsync<MaterialRow>("sp_tf_self_materials",args,Cancellation)).ToList();
        return Ok(new { success=true,data=rows.GroupBy(r=>r.Id).Select(g=>new { id=g.Key.ToString(), subjectId=g.First().SubjectId.ToString(),g.First().SubjectName,g.First().SubjectCode,g.First().Title,g.First().FileName,g.First().FileSize,g.First().Type,g.First().UploadedAt,g.First().DownloadsCount,visibleSections=g.Select(r=>r.SectionId.ToString()).Distinct().ToArray() }).ToArray() });
    },new { p_campus=campusId,p_year=academicYearId });



    private static bool ValidMaterial(string? title,long[]? sections) => !string.IsNullOrWhiteSpace(title) && title.Trim().Length<=250 && sections is { Length: >0 and <=200 } && sections.All(x=>x>0) && sections.Distinct().Count()==sections.Length;
    private static readonly HashSet<string> Extensions = new(StringComparer.OrdinalIgnoreCase) { ".pdf", ".ppt", ".pptx", ".doc", ".docx", ".xls", ".xlsx", ".zip" };
    public async Task<TeachingFacultyResult> Upload(MaterialUpload form)
    {
        if (GetScope() is null) return Forbid();
        if (!ValidMaterial(form.Title,form.VisibleSections) || form.SubjectId<=0 || form.File is null || form.File.Length is <=0 or >10*1024*1024)
            return BadRequest(new {success=false,message="A title, assigned sections and file up to 10 MB are required."});
        var name=Path.GetFileName(form.File.FileName.Replace('\\','/'));
        var extension=Path.GetExtension(name).ToLowerInvariant();
        if (name.Length>255 || !Extensions.Contains(extension)) return BadRequest(new {success=false,message="Unsupported file type or name."});
        using var buffer=new MemoryStream(); await form.File.CopyToAsync(buffer,HttpContext.RequestAborted);
        return await Run("sp_tf_self_material_save",async args => {
            var id=await repository.SingleAsync<long>("sp_tf_self_material_save",args,Cancellation);
            return StatusCode(201,new {success=true,data=new {id=id.ToString()}});
        },new {p_id=(long?)null,p_subject=form.SubjectId,p_title=form.Title.Trim(),p_sections=System.Text.Json.JsonSerializer.Serialize(form.VisibleSections),p_campus=form.CampusId,p_year=form.AcademicYearId,p_filename=name,p_type=extension[1..].ToUpperInvariant(),p_bytes=buffer.ToArray()});
    }
    public Task<TeachingFacultyResult> Edit(long id,MaterialEdit form)
    {
        if (id<=0 || !ValidMaterial(form.Title,form.VisibleSections)) return Task.FromResult<TeachingFacultyResult>(BadRequest(new {success=false,message="A title and assigned sections are required."}));
        return Run("sp_tf_self_material_save",async args => {var saved=await repository.SingleAsync<long>("sp_tf_self_material_save",args,Cancellation); return Ok(new {success=true,data=new {id=saved.ToString()}});},new {p_id=id,p_subject=(long?)null,p_title=form.Title.Trim(),p_sections=System.Text.Json.JsonSerializer.Serialize(form.VisibleSections),p_campus=form.CampusId,p_year=form.AcademicYearId,p_filename=(string?)null,p_type=(string?)null,p_bytes=(byte[]?)null});
    }
    public Task<TeachingFacultyResult> DeleteMaterial(long id,long? campusId,long? academicYearId) => Write("sp_tf_self_material_delete",new {p_id=id,p_campus=campusId,p_year=academicYearId});

    public Task<TeachingFacultyResult> DownloadMaterial(long id,long? campusId,long? academicYearId) => Run("sp_tf_self_material_download",async args => {
        var file=await repository.SingleAsync<MaterialFile>("sp_tf_self_material_download",args,Cancellation);
        return new TeachingFacultyResult(200, Download: file);
    },new {p_id=id,p_campus=campusId,p_year=academicYearId});
}
