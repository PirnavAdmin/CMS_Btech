using BTech.DTOs.TeachingFaculty;

namespace BTech.Services.Interfaces;

public interface ITeachingFacultyService
{
    Task<TeachingFacultyResult> Identity();
    Task<TeachingFacultyResult> Allocations(long? campusId, long? academicYearId);
    Task<TeachingFacultyResult> Students(long? campusId, long? academicYearId, long? sectionId);
    Task<TeachingFacultyResult> Timetable(long? campusId,long? academicYearId,DateOnly? date);
    Task<TeachingFacultyResult> Attendance(DateOnly? fromDate,DateOnly? toDate);
    Task<TeachingFacultyResult> Documents();
    Task<TeachingFacultyResult> Notifications();
    Task<TeachingFacultyResult> MarkRead(long id);
    Task<TeachingFacultyResult> MarkAllRead();
    Task<TeachingFacultyResult> CancelLeave(long id);
    Task<TeachingFacultyResult> Dashboard(long? campusId,long? academicYearId,DateOnly? date);
    Task<TeachingFacultyResult> Electives(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> Exams(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> ExamSchedules(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> Meetings();
    Task<TeachingFacultyResult> Respond(long id,MeetingResponse request);
    Task<TeachingFacultyResult> Events(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> Placements(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> PlacementMentoring(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> UpdatePlacementMentoringStatus(long studentId,string status);
    Task<TeachingFacultyResult> ExportPlacementMentoring();
    Task<TeachingFacultyResult> Materials(long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> Upload(MaterialUpload form);
    Task<TeachingFacultyResult> Edit(long id,MaterialEdit form);
    Task<TeachingFacultyResult> DeleteMaterial(long id,long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> DownloadMaterial(long id,long? campusId,long? academicYearId);
    Task<TeachingFacultyResult> ListAssignments(long? id, long? campus, long? year);
    Task<TeachingFacultyResult> SaveAssignment(long? id, AssignmentRequest request, long? campus, long? year);
    Task<TeachingFacultyResult> ChangeAssignmentStatus(long id, string status, long? campus, long? year);
    Task<TeachingFacultyResult> DeleteAssignment(long id, long? campus, long? year);
    Task<TeachingFacultyResult> SaveAssignmentSubmission(long id, long studentId, AssignmentSubmissionRequest request, long? campus, long? year);
    Task<TeachingFacultyResult> AssignmentGrading(Dictionary<string, decimal>? thresholds);
    Task<TeachingFacultyResult> UploadAssignmentFile(long id, long? studentId, IFormFile file, long? campus, long? year);
    Task<TeachingFacultyResult> AssignmentFile(long id, long fileId, bool delete, long? campus, long? year);
    Task<TeachingFacultyResult> StudentAssignments(long? id, long? fileId = null);
    Task<TeachingFacultyResult> SubmitStudentAssignment(long id, IFormFile file);
}
