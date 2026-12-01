using Microsoft.AspNetCore.Http;

namespace BTech.DTOs.TeachingFaculty;

public sealed record TeachingFacultyScope(long UserId, long CollegeId);
public sealed record TeachingFacultyResult(int StatusCode, object? Body = null, MaterialFile? Download = null);
public sealed record MeetingResponse(string Status);

public sealed class MaterialRow { public long Id {get;set;} public long SubjectId {get;set;} public string SubjectName {get;set;}=""; public string SubjectCode {get;set;}=""; public string Title {get;set;}=""; public string FileName {get;set;}=""; public long FileSize {get;set;} public string Type {get;set;}=""; public string UploadedAt {get;set;}=""; public long DownloadsCount {get;set;} public long SectionId {get;set;} }

public sealed class MaterialUpload { public long SubjectId {get;set;} public long? CampusId {get;set;} public long? AcademicYearId {get;set;} public string Title {get;set;}=""; public long[] VisibleSections {get;set;}=[]; public IFormFile? File {get;set;} }

public sealed class MaterialEdit { public string Title {get;set;}=""; public long[] VisibleSections {get;set;}=[]; public long? CampusId {get;set;} public long? AcademicYearId {get;set;} }

public sealed class MaterialFile { public byte[] Content {get;set;}=[]; public string FileName {get;set;}=""; }
