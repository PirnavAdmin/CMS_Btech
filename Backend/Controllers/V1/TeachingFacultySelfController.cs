using BTech.DTOs.TeachingFaculty;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/teaching-faculty/me")]
public sealed class TeachingFacultySelfController(ITeachingFacultyService service) : ControllerBase
{
    private IActionResult ToResponse(TeachingFacultyResult result)
    {
        if (result.Download is { } file)
        {
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["Cache-Control"] = "no-store";
            return File(file.Content, "application/octet-stream", file.FileName);
        }
        return StatusCode(result.StatusCode, result.Body);
    }
    [HttpGet("identity")]
    [HttpGet("/api/v1/faculty-attendance/me/identity")]
    [HttpGet("/api/v1/student-attendance/me/identity")]
    public async Task<IActionResult> Identity()
        => ToResponse(await service.Identity());

    [HttpGet("allocations")]
    [HttpGet("/api/v1/student-attendance/me/allocations")]
    public async Task<IActionResult> Allocations([FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.Allocations(campusId, academicYearId));

    [HttpGet("students")]
    [HttpGet("/api/v1/student-attendance/me/students")]
    public async Task<IActionResult> Students([FromQuery] long? campusId, [FromQuery] long? academicYearId, [FromQuery] long? sectionId)
        => ToResponse(await service.Students(campusId, academicYearId, sectionId));

    [HttpGet("timetable")]
    public async Task<IActionResult> Timetable([FromQuery] long? campusId,[FromQuery] long? academicYearId,[FromQuery] DateOnly? date)
        => ToResponse(await service.Timetable(campusId, academicYearId, date));

    [HttpGet("attendance")]
    public async Task<IActionResult> Attendance([FromQuery] DateOnly? fromDate,[FromQuery] DateOnly? toDate)
        => ToResponse(await service.Attendance(fromDate, toDate));

    [HttpGet("documents")]
    public async Task<IActionResult> Documents()
        => ToResponse(await service.Documents());

    [HttpGet("notifications")]
    public async Task<IActionResult> Notifications()
        => ToResponse(await service.Notifications());

    [HttpPatch("notifications/{id:long}/read")]
    public async Task<IActionResult> MarkRead(long id)
        => ToResponse(await service.MarkRead(id));

    [HttpPatch("notifications/read-all")]
    public async Task<IActionResult> MarkAllRead()
        => ToResponse(await service.MarkAllRead());

    [HttpPatch("leave/{id:long}/cancel")]
    public async Task<IActionResult> CancelLeave(long id)
        => ToResponse(await service.CancelLeave(id));

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] long? campusId,[FromQuery] long? academicYearId,[FromQuery] DateOnly? date)
        => ToResponse(await service.Dashboard(campusId, academicYearId, date));

    [HttpGet("electives")]
    public async Task<IActionResult> Electives([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.Electives(campusId, academicYearId));

    [HttpGet("exams")]
    public async Task<IActionResult> Exams([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.Exams(campusId, academicYearId));

    [HttpGet("exam-schedules")]
    public async Task<IActionResult> ExamSchedules([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.ExamSchedules(campusId, academicYearId));

    [HttpGet("meetings")]
    public async Task<IActionResult> Meetings()
        => ToResponse(await service.Meetings());

    [HttpPatch("meetings/{id:long}/response")]
    public async Task<IActionResult> Respond(long id,[FromBody] MeetingResponse request)
        => ToResponse(await service.Respond(id, request));

    [HttpGet("events")]
    public async Task<IActionResult> Events([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.Events(campusId, academicYearId));

    [HttpGet("placements")]
    public async Task<IActionResult> Placements([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.Placements(campusId, academicYearId));

    [HttpGet("placement-mentoring")]
    public async Task<IActionResult> PlacementMentoring([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.PlacementMentoring(campusId, academicYearId));

    [HttpPatch("placement-mentoring/{studentId:long}/status")]
    public async Task<IActionResult> UpdatePlacementMentoringStatus(long studentId,[FromBody] PlacementMentoringStatusRequest request)
        => ToResponse(await service.UpdatePlacementMentoringStatus(studentId, request.Status));

    [HttpGet("placement-mentoring/export")]
    public async Task<IActionResult> ExportPlacementMentoring()
        => ToResponse(await service.ExportPlacementMentoring());

    [HttpGet("materials")]
    public async Task<IActionResult> Materials([FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.Materials(campusId, academicYearId));

    [HttpPost("materials")]
    [RequestSizeLimit(12*1024*1024)]
    [RequestFormLimits(MultipartBodyLengthLimit=12*1024*1024)]
    public async Task<IActionResult> Upload([FromForm] MaterialUpload form)
        => ToResponse(await service.Upload(form));

    [HttpPut("materials/{id:long}")]
    public async Task<IActionResult> Edit(long id,[FromBody] MaterialEdit form)
        => ToResponse(await service.Edit(id, form));

    [HttpDelete("materials/{id:long}")]
    public async Task<IActionResult> DeleteMaterial(long id,[FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.DeleteMaterial(id, campusId, academicYearId));

    [HttpGet("materials/{id:long}/download")]
    public async Task<IActionResult> DownloadMaterial(long id,[FromQuery] long? campusId,[FromQuery] long? academicYearId)
        => ToResponse(await service.DownloadMaterial(id, campusId, academicYearId));

    [HttpGet("assignments")]
    [HttpGet("assignments/{id:long}")]
    public async Task<IActionResult> ListAssignments([FromRoute] long? id, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.ListAssignments(id, campusId, academicYearId));

    [HttpPost("assignments")]
    [HttpPut("assignments/{id:long}")]
    [RequestSizeLimit(131072)]
    public async Task<IActionResult> SaveAssignment([FromRoute] long? id, AssignmentRequest request, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.SaveAssignment(id, request, campusId, academicYearId));

    [HttpPatch("assignments/{id:long}/status")]
    public async Task<IActionResult> ChangeAssignmentStatus(long id, AssignmentStatusRequest request, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.ChangeAssignmentStatus(id, request.Status, campusId, academicYearId));

    [HttpDelete("assignments/{id:long}")]
    public async Task<IActionResult> DeleteAssignment(long id, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.DeleteAssignment(id, campusId, academicYearId));

    [HttpPut("assignments/{id:long}/submissions/{studentId:long}")]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> SaveAssignmentSubmission(long id, long studentId, AssignmentSubmissionRequest request,
        [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.SaveAssignmentSubmission(id, studentId, request, campusId, academicYearId));

    [HttpGet("assignments/grading")]
    public async Task<IActionResult> AssignmentGrading() => ToResponse(await service.AssignmentGrading(null));

    [HttpPut("assignments/grading")]
    [RequestSizeLimit(4096)]
    public async Task<IActionResult> SaveAssignmentGrading(Dictionary<string, decimal> thresholds)
        => ToResponse(await service.AssignmentGrading(thresholds));

    [HttpPost("assignments/{id:long}/files")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> UploadAssignmentFile(long id, [FromForm] AssignmentFileUpload form,
        [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.UploadAssignmentFile(id, form.StudentId, form.File, campusId, academicYearId));

    [HttpGet("assignments/{id:long}/files/{fileId:long}/download")]
    public async Task<IActionResult> DownloadAssignmentFile(long id, long fileId, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.AssignmentFile(id, fileId, false, campusId, academicYearId));

    [HttpDelete("assignments/{id:long}/files/{fileId:long}")]
    public async Task<IActionResult> DeleteAssignmentFile(long id, long fileId, [FromQuery] long? campusId, [FromQuery] long? academicYearId)
        => ToResponse(await service.AssignmentFile(id, fileId, true, campusId, academicYearId));

    [HttpGet("/api/v1/student-portal/assignments")]
    [HttpGet("/api/v1/student-portal/assignments/{id:long}")]
    public async Task<IActionResult> StudentAssignments([FromRoute] long? id)
        => ToResponse(await service.StudentAssignments(id));

    [HttpGet("/api/v1/student-portal/assignments/{id:long}/files/{fileId:long}")]
    public async Task<IActionResult> StudentAssignmentFile(long id, long fileId)
        => ToResponse(await service.StudentAssignments(id, fileId));

    [HttpPost("/api/v1/student-portal/assignments/{id:long}/submission")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> SubmitStudentAssignment(long id, IFormFile file)
        => ToResponse(await service.SubmitStudentAssignment(id, file));

}
