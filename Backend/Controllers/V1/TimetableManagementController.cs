using BTech.CampusManagement;
using BTech.Services;
using System.Security.Claims;
using BTech.DTOs.TimetableManagement;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using Dapper;

namespace BTech.Controllers.V1;

[ApiController]
[Route("api/v1/timetable-management")]
[Authorize]
public sealed class TimetableManagementController : ControllerBase
{
    private const string AdminRoles = "SUPER_ADMIN,COLLEGE_ADMIN,PRINCIPAL,HOD";
    private readonly ITimetableService _service;
    private readonly string _connectionString;

    public TimetableManagementController(ITimetableService service, IConfiguration configuration)
    {
        _service = service;
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("DefaultConnection is missing.");
    }

    [HttpGet("lab-timetables")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> GetLabTimetables()
    {
        if (CollegeId() is not long collegeId) return Unauthorized(new { success = false, message = "Your account must be linked to a college." });
        await using var db = new MySqlConnection(_connectionString);
        var rows = await db.QueryAsync("SELECT lab_timetable_id AS labTimetableId, academic_year_id AS academicYearId, program, department_id AS departmentId, branch_id AS branchId, semester_id AS semesterId, subject_id AS subjectId, subject_code AS subjectCode, subject_name AS subjectName, lab_name AS labName, classroom_id AS classroomId, room_number AS roomNumber, faculty_id AS facultyId, faculty_name AS facultyName, section_id AS sectionId, batch, day_of_week AS dayOfWeek, TIME_FORMAT(start_time,'%H:%i') AS startTime, TIME_FORMAT(end_time,'%H:%i') AS endTime, duration_minutes AS durationMinutes, capacity, requirements, remarks, status FROM lab_timetables WHERE college_id=@collegeId ORDER BY FIELD(day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'),start_time", new { collegeId });
        return Ok(Success("Lab timetables retrieved successfully.", rows));
    }

    [HttpPost("lab-timetables")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> CreateLabTimetable([FromBody] LabTimetableRequest request)
        => await SaveLabTimetable(null, request);

    [HttpPut("lab-timetables/{id:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> UpdateLabTimetable(long id, [FromBody] LabTimetableRequest request)
        => await SaveLabTimetable(id, request);

    [HttpDelete("lab-timetables/{id:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> DeleteLabTimetable(long id)
    {
        if (CollegeId() is not long collegeId) return Unauthorized(new { success = false, message = "Your account must be linked to a college." });
        await using var db = new MySqlConnection(_connectionString);
        var changed = await db.ExecuteAsync("DELETE FROM lab_timetables WHERE lab_timetable_id=@id AND college_id=@collegeId", new { id, collegeId });
        return changed == 0 ? NotFound(new { success = false, message = "Lab timetable entry not found." }) : Ok(Success("Lab timetable deleted successfully."));
    }

    private async Task<IActionResult> SaveLabTimetable(long? id, LabTimetableRequest r)
    {
        if (CollegeId() is not long collegeId) return Unauthorized(new { success = false, message = "Your account must be linked to a college." });
        var day = r.DayOfWeek?.Trim();
        if (!new[] { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" }.Contains(day, StringComparer.OrdinalIgnoreCase)) return BadRequest(new { success = false, message = "Select a lab day from Monday to Saturday." });
        if (!TimeSpan.TryParse(r.StartTime, out var start) || !TimeSpan.TryParse(r.EndTime, out var end) || start >= end || end > TimeSpan.FromHours(24)) return BadRequest(new { success = false, message = "End time must be later than start time." });
        if (r.Capacity < 1) return BadRequest(new { success = false, message = "Maximum student capacity must be at least one." });
        if (string.IsNullOrWhiteSpace(r.LabName) || string.IsNullOrWhiteSpace(r.SubjectName) || string.IsNullOrWhiteSpace(r.FacultyName) || string.IsNullOrWhiteSpace(r.Batch)) return BadRequest(new { success = false, message = "Lab, subject, faculty and batch are required." });
        if (!string.IsNullOrWhiteSpace(r.Program) && r.Program.Trim() is not ("B.Tech" or "Degree")) return BadRequest(new { success = false, message = "Program must be B.Tech or Degree." });
        await using var db = new MySqlConnection(_connectionString);
        await db.OpenAsync();
        await using var tx = await db.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        if (r.ClassroomId is long roomId)
        {
            var roomCapacity = await db.QueryFirstOrDefaultAsync<int?>("SELECT capacity FROM classrooms WHERE classroom_id=@roomId AND college_id=@collegeId AND status=1", new { roomId, collegeId }, tx);
            if (roomCapacity is null) { await tx.RollbackAsync(); return BadRequest(new { success = false, message = "Select a valid laboratory from this college." }); }
            if (roomCapacity.Value > 0 && r.Capacity > roomCapacity.Value) { await tx.RollbackAsync(); return BadRequest(new { success = false, message = $"Assigned batch capacity ({r.Capacity}) exceeds the laboratory capacity ({roomCapacity.Value})." }); }
        }
        if (r.SectionId is long sectionId)
        {
            var batchSize = await db.QueryFirstOrDefaultAsync<int?>("SELECT capacity FROM sections WHERE section_id=@sectionId AND college_id=@collegeId AND status=1 AND is_archived=0", new { sectionId, collegeId }, tx);
            if (batchSize is null) { await tx.RollbackAsync(); return BadRequest(new { success = false, message = "Select a valid student section from this college." }); }
            if (r.Capacity < batchSize.Value) { await tx.RollbackAsync(); return BadRequest(new { success = false, message = $"Maximum student capacity ({r.Capacity}) is below the assigned section size ({batchSize.Value})." }); }
        }
        var args = new { collegeId, id, day, start = r.StartTime, end = r.EndTime, lab = r.LabName.Trim(), room = r.RoomNumber?.Trim(), r.ClassroomId, faculty = r.FacultyName.Trim(), r.FacultyId, batch = r.Batch.Trim(), r.SectionId, r.Capacity };
        var conflict = await db.QueryFirstOrDefaultAsync<string>("SELECT CASE WHEN LOWER(lab_name)=LOWER(@lab) OR classroom_id=@ClassroomId OR (NULLIF(@room,'') IS NOT NULL AND LOWER(room_number)=LOWER(@room)) THEN CONCAT('Laboratory ',lab_name,' is already booked for this time.') WHEN faculty_id=@FacultyId OR LOWER(faculty_name)=LOWER(@faculty) THEN CONCAT('Faculty ',faculty_name,' is already assigned to another lab at this time.') WHEN section_id=@SectionId OR LOWER(batch)=LOWER(@batch) THEN CONCAT('Batch ',batch,' already has a laboratory session at this time.') END FROM lab_timetables WHERE college_id=@collegeId AND status='Active' AND day_of_week=@day AND (@id IS NULL OR lab_timetable_id<>@id) AND start_time < @end AND end_time > @start AND (LOWER(lab_name)=LOWER(@lab) OR classroom_id=@ClassroomId OR (NULLIF(@room,'') IS NOT NULL AND LOWER(room_number)=LOWER(@room)) OR faculty_id=@FacultyId OR LOWER(faculty_name)=LOWER(@faculty) OR section_id=@SectionId OR LOWER(batch)=LOWER(@batch)) LIMIT 1", args, tx);
        if (conflict is not null) { await tx.RollbackAsync(); return Conflict(new { success = false, message = conflict }); }
        var payload = new { collegeId, r.AcademicYearId, r.Program, r.DepartmentId, r.BranchId, r.SemesterId, r.SubjectId, SubjectCode = r.SubjectCode?.Trim(), SubjectName = r.SubjectName.Trim(), LabName = r.LabName.Trim(), r.ClassroomId, RoomNumber = r.RoomNumber?.Trim(), r.FacultyId, FacultyName = r.FacultyName.Trim(), r.SectionId, Batch = r.Batch.Trim(), Day = char.ToUpperInvariant(day![0]) + day[1..].ToLowerInvariant(), Start = start, End = end, Duration = (int)(end-start).TotalMinutes, r.Capacity, Requirements = r.Requirements?.Trim(), Remarks = r.Remarks?.Trim(), Status = string.Equals(r.Status,"Inactive",StringComparison.OrdinalIgnoreCase)?"Inactive":"Active", UserId = UserId() };
        if (id is null)
            await db.ExecuteAsync("INSERT INTO lab_timetables(college_id,academic_year_id,program,department_id,branch_id,semester_id,subject_id,subject_code,subject_name,lab_name,classroom_id,room_number,faculty_id,faculty_name,section_id,batch,day_of_week,start_time,end_time,duration_minutes,capacity,requirements,remarks,status,created_by,updated_by) VALUES(@collegeId,@AcademicYearId,@Program,@DepartmentId,@BranchId,@SemesterId,@SubjectId,@SubjectCode,@SubjectName,@LabName,@ClassroomId,@RoomNumber,@FacultyId,@FacultyName,@SectionId,@Batch,@Day,@Start,@End,@Duration,@Capacity,@Requirements,@Remarks,@Status,@UserId,@UserId)", payload, tx);
        else
        {
            var changed = await db.ExecuteAsync("UPDATE lab_timetables SET academic_year_id=@AcademicYearId,program=@Program,department_id=@DepartmentId,branch_id=@BranchId,semester_id=@SemesterId,subject_id=@SubjectId,subject_code=@SubjectCode,subject_name=@SubjectName,lab_name=@LabName,classroom_id=@ClassroomId,room_number=@RoomNumber,faculty_id=@FacultyId,faculty_name=@FacultyName,section_id=@SectionId,batch=@Batch,day_of_week=@Day,start_time=@Start,end_time=@End,duration_minutes=@Duration,capacity=@Capacity,requirements=@Requirements,remarks=@Remarks,status=@Status,updated_by=@UserId,updated_at=CURRENT_TIMESTAMP WHERE lab_timetable_id=@Id AND college_id=@collegeId", new { payload.collegeId, payload.AcademicYearId, payload.Program, payload.DepartmentId, payload.BranchId, payload.SemesterId, payload.SubjectId, payload.SubjectCode, payload.SubjectName, payload.LabName, payload.ClassroomId, payload.RoomNumber, payload.FacultyId, payload.FacultyName, payload.SectionId, payload.Batch, payload.Day, payload.Start, payload.End, payload.Duration, payload.Capacity, payload.Requirements, payload.Remarks, payload.Status, payload.UserId, Id = id }, tx);
            if (changed == 0) { await tx.RollbackAsync(); return NotFound(new { success = false, message = "Lab timetable entry not found." }); }
        }
        await tx.CommitAsync();
        return StatusCode(id is null ? 201 : 200, Success(id is null ? "Lab timetable created successfully." : "Lab timetable updated successfully."));
    }

    public sealed class LabTimetableRequest
    {
        public long? AcademicYearId { get; set; } public string? Program { get; set; } public long? DepartmentId { get; set; } public long? BranchId { get; set; } public long? SemesterId { get; set; } public long? SubjectId { get; set; }
        public string? SubjectCode { get; set; } public string? SubjectName { get; set; } public string? LabName { get; set; } public long? ClassroomId { get; set; } public string? RoomNumber { get; set; } public long? FacultyId { get; set; } public string? FacultyName { get; set; } public long? SectionId { get; set; }
        public string? Batch { get; set; } public string? DayOfWeek { get; set; } public string? StartTime { get; set; } public string? EndTime { get; set; } public int Capacity { get; set; } public string? Requirements { get; set; } public string? Remarks { get; set; } public string? Status { get; set; }
    }

    [HttpGet("periods")]
    public async Task<IActionResult> GetPeriods([FromQuery] long academicYearId)
        => await Execute(() => _service.GetPeriodsAsync(academicYearId), "Period configuration retrieved successfully.");

    [HttpPost("periods/automatic")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> GenerateAutomaticPeriods([FromBody] AutomaticPeriodSetupRequest request)
        => await Execute(() => _service.GenerateAutomaticPeriodsAsync(request, UserId()), "Automatic period configuration saved successfully.");

    [HttpPost("periods")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> CreatePeriod([FromBody] PeriodConfigurationRequest request)
        => await Execute(() => _service.CreatePeriodAsync(request, UserId()), "Period created successfully.", StatusCodes.Status201Created, id => new { periodId = id });

    [HttpPut("periods/{periodId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> UpdatePeriod(long periodId, [FromBody] PeriodConfigurationRequest request)
        => await Execute(() => _service.UpdatePeriodAsync(periodId, request, UserId()), "Period updated successfully.");

    [HttpDelete("periods/{periodId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> DeletePeriod(long periodId)
        => await Execute(() => _service.DeletePeriodAsync(periodId, UserId()), "Period deactivated successfully.");

    [HttpPut("periods/reorder")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> ReorderPeriods([FromBody] PeriodReorderRequest request)
        => await Execute(() => _service.ReorderPeriodsAsync(request, UserId()), "Periods reordered successfully.");

    [HttpGet("calendar")]
    public async Task<IActionResult> GetCalendar([FromQuery] long academicYearId)
        => await Execute(() => _service.GetCalendarAsync(academicYearId), "Academic calendar retrieved successfully.");

    [HttpPut("calendar")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> SaveCalendar([FromBody] CalendarConfigurationRequest request)
        => await Execute(() => _service.SaveCalendarAsync(request, UserId()), "Academic calendar saved successfully.");

    [CampusScoped]
    [HttpGet("classrooms")]
    public async Task<IActionResult> GetClassrooms([FromQuery] long? collegeId = null, [FromQuery] bool activeOnly = true)
    {
        var effectiveCollege = CollegeDataScope.Resolve(HttpContext, collegeId);
        try { return Ok(Success("Classrooms retrieved successfully.", await _service.GetClassroomsAsync(effectiveCollege, activeOnly))); }
        catch (Exception ex) { return Error(ex); }
    }

    [HttpPost("classrooms")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> CreateClassroom([FromBody] ClassroomRequest request)
    {
        if (!IsSuperAdmin()) request.CollegeId = CollegeId() ?? throw new UnauthorizedAccessException("College context is missing from the token.");
        return await Execute(() => _service.CreateClassroomAsync(request, UserId()), "Classroom created successfully.", StatusCodes.Status201Created, id => new { classroomId = id });
    }

    [HttpPut("classrooms/{classroomId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> UpdateClassroom(long classroomId, [FromBody] ClassroomRequest request)
    {
        if (!IsSuperAdmin()) request.CollegeId = CollegeId() ?? throw new UnauthorizedAccessException("College context is missing from the token.");
        return await Execute(() => _service.UpdateClassroomAsync(classroomId, request, UserId()), "Classroom updated successfully.");
    }

    [HttpGet("timetables")]
    public async Task<IActionResult> ListTimetables([FromQuery] long? academicYearId = null, [FromQuery] long? courseId = null, [FromQuery] long? branchId = null, [FromQuery] long? semesterId = null, [FromQuery] long? sectionId = null, [FromQuery] string? status = null)
        => await Execute(() => _service.ListTimetablesAsync(academicYearId, courseId, branchId, semesterId, sectionId, status, CollegeId(), IsSuperAdmin()), "Timetables retrieved successfully.");

    [HttpGet("timetables/{timetableId:long}")]
    public async Task<IActionResult> GetTimetable(long timetableId)
        => await Execute(() => _service.GetTimetableAsync(timetableId, CollegeId(), IsSuperAdmin()), "Timetable details retrieved successfully.");

    [HttpPost("timetables")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> CreateTimetable([FromBody] CreateAdvancedTimetableRequest request)
        => await Execute(() => _service.CreateTimetableAsync(request, UserId(), CollegeId(), IsSuperAdmin()), "Draft timetable created successfully.", StatusCodes.Status201Created, id => new { timetableId = id });

    [HttpPut("timetables/{timetableId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> UpdateTimetable(long timetableId, [FromBody] UpdateAdvancedTimetableRequest request)
        => await Execute(() => _service.UpdateTimetableAsync(timetableId, request, UserId(), CollegeId(), IsSuperAdmin()), "Timetable setup updated successfully.");

    [HttpPost("timetables/{timetableId:long}/sync-periods")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> SyncPeriods(long timetableId)
        => await Execute(() => _service.SyncSlotsAsync(timetableId, UserId(), CollegeId(), IsSuperAdmin()), "Timetable slots synchronized successfully.");

    [HttpGet("timetables/{timetableId:long}/requirements")]
    public async Task<IActionResult> GetRequirements(long timetableId)
        => await Execute(() => _service.GetRequirementsAsync(timetableId, CollegeId(), IsSuperAdmin()), "Weekly subject requirements retrieved successfully.");

    [HttpPut("timetables/{timetableId:long}/requirements")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> SaveRequirements(long timetableId, [FromBody] SaveTimetableRequirementsRequest request)
        => await Execute(() => _service.SaveRequirementsAsync(timetableId, request, UserId(), CollegeId(), IsSuperAdmin()), "Weekly subject requirements saved successfully.");

    [HttpPost("generation-batches")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> GenerateBatch([FromBody] GenerateTimetableBatchRequest request)
        => await Execute(() => _service.GenerateBatchAsync(request, UserId(), CollegeId(), IsSuperAdmin()), "All selected timetable drafts generated successfully.");

    [HttpPost("timetables/{timetableId:long}/generate")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> Generate(long timetableId, [FromBody] GenerateTimetableRequest request)
        => await Execute(() => _service.GenerateAsync(timetableId, request, false, UserId(), CollegeId(), IsSuperAdmin()), "Timetable generation completed.");

    [HttpGet("timetables/{timetableId:long}/status")]
    public async Task<IActionResult> GetStatus(long timetableId)
        => await Execute(() => _service.GetStatusAsync(timetableId, CollegeId(), IsSuperAdmin()), "Timetable status retrieved successfully.");

    [HttpPost("timetables/{timetableId:long}/regenerate")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> Regenerate(long timetableId, [FromBody] GenerateTimetableRequest request)
        => await Execute(() => _service.RegenerateAsync(timetableId, request, UserId(), CollegeId(), IsSuperAdmin()), "Timetable regeneration completed.");

    [HttpGet("timetables/{timetableId:long}/rooms/availability")]
    public async Task<IActionResult> RoomAvailability(long timetableId, [FromQuery] long timetableSlotId, [FromQuery] string dayOfWeek)
        => await Execute(() => _service.GetRoomAvailabilityAsync(timetableId, timetableSlotId, dayOfWeek, CollegeId(), IsSuperAdmin()), "Room availability retrieved successfully.");

    [HttpPost("timetables/{timetableId:long}/generate-missing")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> GenerateMissing(long timetableId, [FromBody] GenerateTimetableRequest request)
        => await Execute(() => _service.GenerateAsync(timetableId, request, true, UserId(), CollegeId(), IsSuperAdmin()), "Missing timetable slots generation completed.");

    [HttpGet("timetables/{timetableId:long}/entries")]
    public async Task<IActionResult> ListEntries(long timetableId, [FromQuery] long? facultyId = null, [FromQuery] string? dayOfWeek = null)
        => await Execute(() => _service.ListEntriesAsync(timetableId, facultyId, dayOfWeek, CollegeId(), IsSuperAdmin()), "Timetable entries retrieved successfully.");

    [HttpPost("timetables/{timetableId:long}/entries")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> AddEntry(long timetableId, [FromBody] ManualTimetableEntryRequest request)
        => await Execute(() => _service.AddEntryAsync(timetableId, request, UserId(), CollegeId(), IsSuperAdmin()), "Class added to draft timetable successfully.", StatusCodes.Status201Created);

    [HttpPut("timetables/{timetableId:long}/entries/{entryId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> UpdateEntry(long timetableId, long entryId, [FromBody] ManualTimetableEntryRequest request)
        => await Execute(() => _service.UpdateEntryAsync(timetableId, entryId, request, UserId(), CollegeId(), IsSuperAdmin()), "Class updated successfully.");

    [HttpPut("timetables/{timetableId:long}/entries/{entryId:long}/move")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> MoveEntry(long timetableId, long entryId, [FromBody] MoveTimetableEntryRequest request)
        => await Execute(() => _service.MoveEntryAsync(timetableId, entryId, request, UserId(), CollegeId(), IsSuperAdmin()), "Class moved successfully.");

    [HttpDelete("timetables/{timetableId:long}/entries/{entryId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> DeleteEntry(long timetableId, long entryId)
        => await Execute(() => _service.DeleteEntryAsync(timetableId, entryId, UserId(), CollegeId(), IsSuperAdmin()), "Class removed from draft timetable successfully.");

    [HttpPost("timetables/{timetableId:long}/validate")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> ValidateTimetable(long timetableId)
        => await Execute(() => _service.ValidateAsync(timetableId, CollegeId(), IsSuperAdmin()), "Timetable validation completed.");

    [HttpPost("timetables/{timetableId:long}/validate-global")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> ValidateGlobal(long timetableId)
        => await Execute(() => _service.ValidateGlobalAsync(timetableId, CollegeId(), IsSuperAdmin()), "Global timetable validation completed.");

    [HttpPost("timetables/{timetableId:long}/revisions")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> CreateRevision(long timetableId, [FromBody] CreateTimetableRevisionRequest request)
        => await Execute(() => _service.CreateRevisionAsync(timetableId, request, UserId(), CollegeId(), IsSuperAdmin()),
            "Revision draft created successfully.", StatusCodes.Status201Created);

    [HttpPost("publication-batches")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> PublishBatch([FromBody] PublishTimetableBatchRequest request)
        => await Execute(() => _service.PublishBatchAsync(request, UserId(), CollegeId(), IsSuperAdmin()),
            "Timetable publication batch completed.");

    [HttpPost("timetables/{timetableId:long}/publish")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> Publish(long timetableId)
        => await Execute(() => _service.PublishAsync(timetableId, UserId(), CollegeId(), IsSuperAdmin()), "Timetable published successfully.");

    [HttpDelete("timetables/{timetableId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> DeleteDraft(long timetableId)
        => await Execute(() => _service.DeleteDraftAsync(timetableId, UserId(), CollegeId(), IsSuperAdmin()), "Draft timetable deleted successfully.");

    [HttpPost("timetables/{timetableId:long}/reopen")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> Reopen(long timetableId)
        => await Execute(() => _service.ReopenAsync(timetableId, UserId(), CollegeId(), IsSuperAdmin()), "Timetable moved back to Draft successfully.");

    [HttpGet("views/faculty/{facultyId:long}")]
    public async Task<IActionResult> FacultyView(long facultyId, [FromQuery] long? academicYearId = null, [FromQuery] DateTime? date = null)
        => await Execute(() => _service.GetFacultyViewAsync(facultyId, academicYearId, date, CollegeId(), IsSuperAdmin()), "Faculty timetable retrieved successfully.");

    [HttpGet("views/me")]
    [Authorize(Roles = "STUDENT")]
    public async Task<IActionResult> MyTimetable([FromQuery] DateTime? date = null)
    {
        if (UserId() is not long userId || userId <= 0 || CollegeId() is not long collegeId)
            return Unauthorized(new { success = false, message = "Your account must be linked to a college to view your timetable." });

        return await Execute(() => _service.GetMyStudentViewAsync(userId, collegeId, date),
            "Student timetable retrieved successfully.");
    }

    [HttpGet("views/student/{studentId:long}")]
    [Authorize(Roles = AdminRoles)]
    public async Task<IActionResult> StudentView(long studentId, [FromQuery] long? academicYearId = null, [FromQuery] DateTime? date = null)
        => await Execute(() => _service.GetStudentViewAsync(studentId, academicYearId, date, CollegeId(), IsSuperAdmin()), "Student timetable retrieved successfully.");

    [HttpGet("views/classroom/{classroomId:long}")]
    public async Task<IActionResult> ClassroomView(long classroomId, [FromQuery] long? academicYearId = null, [FromQuery] DateTime? date = null)
        => await Execute(() => _service.GetClassroomViewAsync(classroomId, academicYearId, date, CollegeId(), IsSuperAdmin()), "Classroom timetable retrieved successfully.");

    [HttpGet("views/section/{sectionId:long}")]
    public async Task<IActionResult> SectionView(long sectionId, [FromQuery] long? academicYearId = null, [FromQuery] DateTime? date = null)
        => await Execute(() => _service.GetSectionViewAsync(sectionId, academicYearId, date, CollegeId(), IsSuperAdmin()), "Section timetable retrieved successfully.");

    [HttpGet("occurrences")]
    public async Task<IActionResult> Occurrences([FromQuery] DateTime date, [FromQuery] long? sectionId = null, [FromQuery] long? facultyId = null, [FromQuery] long? classroomId = null)
        => await Execute(() => _service.GetOccurrencesAsync(date, sectionId, facultyId, classroomId, CollegeId(), IsSuperAdmin()), "Scheduled class occurrences resolved successfully.");

    private async Task<IActionResult> Execute<T>(Func<Task<T>> action, string message, int status = 200, Func<T, object>? map = null)
    {
        try { var data = await action(); return StatusCode(status, Success(message, map is null ? data : map(data))); }
        catch (Exception ex) { return Error(ex); }
    }
    private async Task<IActionResult> Execute(Func<Task> action, string message)
    {
        try { await action(); return Ok(Success(message)); } catch (Exception ex) { return Error(ex); }
    }
    private object Success(string message, object? data = null) => data is null ? new { success = true, message } : new { success = true, message, data };
    private IActionResult Error(Exception ex)
    {
        if (ex is ArgumentException) return BadRequest(new { success = false, message = ex.Message });
        if (ex is KeyNotFoundException) return NotFound(new { success = false, message = ex.Message });
        if (ex is UnauthorizedAccessException) return Unauthorized(new { success = false, message = ex.Message });
        if (ex is MySqlException my && my.SqlState == "45000") return Conflict(new { success = false, message = my.Message });
        return StatusCode(500, new { success = false, message = "Unable to process timetable request." });
    }
    private long? UserId() { var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? User.FindFirstValue("user_id"); return long.TryParse(raw, out var id) ? id : null; }
    private long? CollegeId() { var raw = User.FindFirstValue("collegeId"); return long.TryParse(raw, out var id) && id > 0 ? id : null; }
    private bool IsSuperAdmin() => User.IsInRole("SUPER_ADMIN");
}
