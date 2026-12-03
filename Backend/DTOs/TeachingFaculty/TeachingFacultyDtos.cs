using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;

namespace BTech.DTOs.TeachingFaculty;

public sealed record TeachingFacultyScope(long UserId, long CollegeId);
public sealed record TeachingFacultyResult(int StatusCode, object? Body = null, MaterialFile? Download = null);
public sealed record MeetingResponse(string Status);

public sealed class MaterialRow { public long Id {get;set;} public long SubjectId {get;set;} public string SubjectName {get;set;}=""; public string SubjectCode {get;set;}=""; public string Title {get;set;}=""; public string FileName {get;set;}=""; public long FileSize {get;set;} public string Type {get;set;}=""; public string UploadedAt {get;set;}=""; public long DownloadsCount {get;set;} public long SectionId {get;set;} }

public sealed class MaterialUpload { public long SubjectId {get;set;} public long? CampusId {get;set;} public long? AcademicYearId {get;set;} public string Title {get;set;}=""; public long[] VisibleSections {get;set;}=[]; public IFormFile? File {get;set;} }

public sealed class MaterialEdit { public string Title {get;set;}=""; public long[] VisibleSections {get;set;}=[]; public long? CampusId {get;set;} public long? AcademicYearId {get;set;} }

public sealed class MaterialFile { public byte[] Content {get;set;}=[]; public string FileName {get;set;}=""; }

public sealed record AssignmentRequest(
    long AllocationId,
    [property: Required, StringLength(250)] string Title,
    [property: StringLength(8000)] string? Description,
    [property: StringLength(8000)] string? Instructions,
    [property: Required, StringLength(40)] string Type,
    DateOnly StartDate, DateOnly DueDate, DateOnly SubmissionDeadline,
    [property: Range(0.01, 10000)] decimal MaxMarks,
    [property: Required, StringLength(20)] string Priority,
    [property: Required, StringLength(20)] string Difficulty,
    [property: Required] string Status, bool AllowResubmission,
    [property: Required, MinLength(1), MaxLength(1000)] long[] StudentIds);

public sealed record AssignmentStatusRequest([property: Required] string Status);

public sealed class AssignmentFileUpload
{
    [Required]
    public IFormFile File { get; set; } = null!;
    public long? StudentId { get; set; }
}

public sealed record AssignmentSubmissionRequest(
    [property: Required] string Status, DateTime? SubmittedAt, decimal? Marks, string? Grade, bool GradeOverride,
    [property: StringLength(8000)] string? Feedback);

public sealed class AssignmentReadRow
{
    public long Id { get; set; }
    public string Details { get; set; } = "{}";
    public string Status { get; set; } = "";
    public string? AcademicYear { get; set; }
    public string? SubjectName { get; set; }
    public string? FacultyName { get; set; }
    public string? SubmissionStatus { get; set; }
    public string? StudentIds { get; set; }
    public string? Submissions { get; set; }
    public string? ReferenceFiles { get; set; }
}
