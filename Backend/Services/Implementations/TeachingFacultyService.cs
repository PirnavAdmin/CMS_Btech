using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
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
    private static readonly JsonSerializerOptions AssignmentJson = new(JsonSerializerDefaults.Web);
    private static readonly string[] AssignmentStatuses = ["Draft", "Published", "Closed", "Archived"];
    private static readonly string[] Grades = ["A+", "A", "B+", "B", "C"];
    private static Dictionary<string, decimal> DefaultThresholds() => new() { ["A+"] = 90, ["A"] = 80, ["B+"] = 70, ["B"] = 60, ["C"] = 50 };
    private static TeachingFacultyResult AssignmentError(string message) => BadRequest(new { success = false, message });
    private static TeachingFacultyResult AssignmentMissing() => StatusCode(404, new { success = false, message = "Assignment or related record was not found." });

    public Task<TeachingFacultyResult> ListAssignments(long? id, long? campus, long? year)
        => Run("sp_tf_self_assignment_list", async args =>
        {
            var rows = await repository.ListAsync<AssignmentReadRow>("sp_tf_self_assignment_list", args, Cancellation);
            if (id.HasValue && rows.Count == 0) return AssignmentMissing();
            var faculty = GetScope()!;
            var criteria = await LoadThresholds(new { p_user = faculty.UserId, p_college = faculty.CollegeId, p_thresholds = (string?)null });
            return AssignmentResponse(rows, id, criteria);
        }, new { p_id = id, p_campus = campus, p_year = year });

    public Task<TeachingFacultyResult> SaveAssignment(long? id, AssignmentRequest request, long? campus, long? year)
    {
        if (!AssignmentStatuses.Contains(request.Status) || request.AllocationId <= 0 || string.IsNullOrWhiteSpace(request.Title) ||
            request.StartDate == default || request.DueDate < request.StartDate || request.SubmissionDeadline < request.DueDate ||
            request.StudentIds.Any(student => student <= 0) || request.StudentIds.Distinct().Count() != request.StudentIds.Length)
            return Task.FromResult(AssignmentError("Enter valid dates, assignment status, and distinct student IDs."));
        var details = JsonSerializer.SerializeToNode(request with { Title = request.Title.Trim() }, AssignmentJson)!.AsObject();
        details.Remove("studentIds");
        details.Remove("status");
        return Run("sp_tf_self_assignment_save", async args =>
        {
            var savedId = await repository.SingleAsync<long>("sp_tf_self_assignment_save", args, Cancellation);
            return StatusCode(id.HasValue ? 200 : 201, new { success = true, data = new { id = savedId, request.Status } });
        }, new { p_id = id, p_campus = campus, p_year = year, p_allocation = request.AllocationId, p_status = request.Status,
            p_details = details.ToJsonString(), p_students = JsonSerializer.Serialize(request.StudentIds) });
    }

    public Task<TeachingFacultyResult> ChangeAssignmentStatus(long id, string status, long? campus, long? year)
        => AssignmentStatuses.Contains(status)
            ? Write("sp_tf_self_assignment_change", new { p_id = id, p_campus = campus, p_year = year, p_status = status })
            : Task.FromResult(AssignmentError("Choose a valid assignment status."));

    public Task<TeachingFacultyResult> DeleteAssignment(long id, long? campus, long? year)
        => Write("sp_tf_self_assignment_change", new { p_id = id, p_campus = campus, p_year = year, p_status = (string?)null });

    public Task<TeachingFacultyResult> SaveAssignmentSubmission(long id, long studentId, AssignmentSubmissionRequest request, long? campus, long? year)
    {
        var submitted = request.Status is "Submitted" or "Late";
        if ((!submitted && request.Status is not ("Pending" or "Not Submitted")) || request.Marks < 0 ||
            (!submitted && request.Marks.HasValue) ||
            request.GradeOverride && (request.Marks == null || !(Grades.Contains(request.Grade) || request.Grade == "F")))
            return Task.FromResult(AssignmentError("Enter a valid submission status, marks, and grade."));
        var now = DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330));
        var data = new { request.Status, submittedAt = submitted ? request.SubmittedAt ?? now.DateTime : (DateTime?)null,
            request.Marks, grade = request.GradeOverride ? request.Grade : null, request.GradeOverride, request.Feedback,
            evaluatedAt = request.Marks.HasValue ? now : (DateTimeOffset?)null };
        return Write("sp_tf_self_assignment_submission", new { p_id = id, p_student = studentId, p_campus = campus,
            p_year = year, p_submission = JsonSerializer.Serialize(data, AssignmentJson) });
    }

    public Task<TeachingFacultyResult> AssignmentGrading(Dictionary<string, decimal>? thresholds)
    {
        if (thresholds != null)
        {
            var values = Grades.Select(grade => thresholds.GetValueOrDefault(grade, -1)).ToArray();
            if (thresholds.Count != Grades.Length || values.Any(value => value is < 0 or > 100) ||
                values.Zip(values.Skip(1)).Any(pair => pair.First <= pair.Second))
                return Task.FromResult(AssignmentError("Enter descending thresholds for A+, A, B+, B, and C between 0 and 100."));
        }
        return Run("sp_tf_self_assignment_grading", async args => Ok(new { success = true, data = await LoadThresholds(args) }),
            new { p_thresholds = thresholds == null ? null : JsonSerializer.Serialize(thresholds) });
    }

    private async Task<Dictionary<string, decimal>> LoadThresholds(object parameters)
    {
        var json = await repository.SingleAsync<string?>("sp_tf_self_assignment_grading", parameters, Cancellation);
        return json == null ? DefaultThresholds() : JsonSerializer.Deserialize<Dictionary<string, decimal>>(json)!;
    }

    public async Task<TeachingFacultyResult> UploadAssignmentFile(long id, long? studentId, IFormFile file, long? campus, long? year)
    {
        if (GetScope() is null) return Forbid();
        var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
        if (file.Length is <= 0 or > 5 * 1024 * 1024 || string.IsNullOrWhiteSpace(name) || name.Length > 255 || name.Any(char.IsControl))
            return AssignmentError("Select an attachment up to 5 MB with a valid file name.");
        await using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, Cancellation);
        return await Run("sp_tf_self_assignment_upload", async args =>
        {
            var fileId = await repository.SingleAsync<long>("sp_tf_self_assignment_upload", args, Cancellation);
            return StatusCode(201, new { success = true, data = new { id = fileId, name, studentId, size = file.Length } });
        }, new { p_id = id, p_student = studentId, p_campus = campus, p_year = year, p_name = name, p_bytes = buffer.ToArray() });
    }

    public Task<TeachingFacultyResult> AssignmentFile(long id, long fileId, bool delete, long? campus, long? year)
    {
        const string procedure = "sp_tf_self_assignment_file";
        var values = new { p_id = id, p_file = fileId, p_delete = delete, p_campus = campus, p_year = year };
        return delete ? Write(procedure, values) : Run(procedure, async args =>
            new TeachingFacultyResult(200, Download: await repository.SingleAsync<MaterialFile>(procedure, args, Cancellation)), values);
    }

    public async Task<TeachingFacultyResult> StudentAssignments(long? id, long? fileId = null)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return StatusCode(403, new { success = false, message = "An active student account is required." });
        try
        {
            var user = CollegeDataScope.Actor(HttpContext);
            var college = CollegeDataScope.Resolve(HttpContext, required: true);
            var excluded = await repository.ExcludedAssignmentsAsync(user, college!.Value, Cancellation);
            if (id.HasValue && excluded.Contains(id.Value)) return AssignmentMissing();
            if (fileId.HasValue)
            {
                var file = await repository.SingleAsync<MaterialFile>("sp_tf_student_assignment_file",
                    new { p_user = user, p_college = college, p_id = id, p_file = fileId }, Cancellation);
                return new TeachingFacultyResult(200, Download: file);
            }
            var rows = await repository.ListAsync<AssignmentReadRow>("sp_tf_student_assignments",
                new { p_user = user, p_college = college, p_id = id }, Cancellation);
            return AssignmentResponse(rows.Where(row => !excluded.Contains(row.Id)).ToList(), id);
        }
        catch (ContractException ex) { return StatusCode(ex.StatusCode, new { success = false, message = ex.Message }); }
        catch (MySqlException ex) when (ex.Number == 1644 && ex.Message == "TF_NOT_FOUND")
        { return AssignmentMissing(); }
    }

    public async Task<TeachingFacultyResult> SubmitStudentAssignment(long id, IFormFile file)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return StatusCode(403, new { success = false, message = "An active student account is required." });

        var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
        if (file.Length is < 5 or > 5 * 1024 * 1024 || name.Length > 255 || name.Any(char.IsControl) ||
            !string.Equals(Path.GetExtension(name), ".pdf", StringComparison.OrdinalIgnoreCase))
            return AssignmentError("Select a PDF file up to 5 MB.");

        await using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, Cancellation);
        var bytes = buffer.ToArray();
        if (!bytes.AsSpan().StartsWith("%PDF-"u8))
            return AssignmentError("Select a valid PDF file.");

        try
        {
            var user = CollegeDataScope.Actor(HttpContext);
            var college = CollegeDataScope.Resolve(HttpContext, required: true);
            if ((await repository.ExcludedAssignmentsAsync(user, college!.Value, Cancellation)).Contains(id))
                return AssignmentMissing();
            await repository.ExecuteAsync("sp_tf_student_assignment_submit",
                new { p_user = user, p_college = college, p_id = id, p_name = name, p_bytes = bytes }, Cancellation);
            return StatusCode(201, new { success = true, data = new { id, submissionStatus = "Submitted" } });
        }
        catch (ContractException ex) { return StatusCode(ex.StatusCode, new { success = false, message = ex.Message }); }
        catch (MySqlException ex) when (ex.Number == 1644 && ex.Message == "TF_NOT_FOUND")
        { return AssignmentMissing(); }
        catch (MySqlException ex) when (ex.Number == 1644 &&
            ex.Message is "TF_SUBMISSION_CLOSED" or "TF_SUBMISSION_WINDOW")
        { return StatusCode(409, new { success = false, message = "This assignment is not accepting submissions." }); }
        catch (MySqlException ex) when (ex.Number == 1644 && ex.Message == "TF_SUBMISSION_GRADED")
        { return StatusCode(409, new { success = false, message = "This assignment has already been graded." }); }
        catch (MySqlException ex) when (ex.Number == 1644 &&
            ex.Message is "TF_RESUBMISSION_DENIED" or "TF_RESUBMISSION_DISABLED")
        { return StatusCode(409, new { success = false, message = "This assignment does not allow another submission." }); }
    }

    private static TeachingFacultyResult AssignmentResponse(IReadOnlyList<AssignmentReadRow> rows, long? id,
        Dictionary<string, decimal>? thresholds = null)
    {
        if (id.HasValue && rows.Count == 0) return AssignmentMissing();
        var assignments = rows.Select(row =>
        {
            var details = JsonNode.Parse(row.Details)!.AsObject();
            details["id"] = row.Id;
            details["status"] = row.Status;
            details["academicYear"] = row.AcademicYear;
            details["referenceFiles"] = JsonNode.Parse(row.ReferenceFiles ?? "[]");
            if (thresholds == null)
            {
                details["subjectName"] = row.SubjectName;
                details["facultyName"] = row.FacultyName;
                details["submissionStatus"] = row.SubmissionStatus ?? "Pending";
            }
            else
            {
                details["studentIds"] = JsonNode.Parse(row.StudentIds ?? "[]");
                var submissions = JsonNode.Parse(row.Submissions ?? "{}")!.AsObject();
                foreach (var (_, submission) in submissions)
                    if (submission?["marks"] is JsonValue marks && submission["gradeOverride"]?.GetValue<bool>() != true)
                    {
                        var percent = marks.GetValue<decimal>() / details["maxMarks"]!.GetValue<decimal>() * 100;
                        submission["grade"] = Grades.FirstOrDefault(grade => percent >= thresholds[grade]) ?? "F";
                    }
                details["submissions"] = submissions;
            }
            return details;
        }).ToArray();
        return Ok(new { success = true, data = id.HasValue ? (object)assignments[0] : assignments });
    }
    private bool IsHodTeachingAction()
    {
        var path = HttpContext.Request.Path;
        if (path.StartsWithSegments("/api/v1/student-attendance/me", out var action))
            return action.Value?.Trim('/').ToLowerInvariant() is "identity" or "allocations" or "students";
        if (path.StartsWithSegments("/api/v1/faculty-attendance/me", out var selfAction))
            return selfAction.Value?.Trim('/').ToLowerInvariant() is "identity";
        if (!path.StartsWithSegments("/api/v1/teaching-faculty/me", out var rest)) return false;
        return rest.Value?.Trim('/').Split('/')[0].ToLowerInvariant() is
            "identity" or "allocations" or "students" or "timetable" or "materials" or "assignments"
            or "meetings" or "events" or "exams" or "exam-schedules" or "attendance" or "leave";
    }

    private TeachingFacultyScope? GetScope()
    {
        if (HttpContext.Items[ModulePermissionMiddleware.ActiveRolesItem] is not HashSet<string> roles ||
            (!roles.Contains("FACULTY") && !(roles.Contains("HOD") && IsHodTeachingAction())) ||
            roles.Contains("NON_TEACHING") || roles.Contains("STUDENT") ||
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
