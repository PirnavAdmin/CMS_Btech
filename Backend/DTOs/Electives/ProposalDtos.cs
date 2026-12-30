using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Electives;

public sealed record SectionSeats([Range(1,long.MaxValue)] long SectionId,[Range(1,10000)] int Capacity);
public sealed record ProposalSchedule([Range(1,int.MaxValue)] int Revision,
    DateTimeOffset OpensAt,DateTimeOffset ClosesAt,[Required,MaxLength(900)] string Note);

public sealed record ProposalOption([Range(1,long.MaxValue)] long SubjectId,
    [Range(1,long.MaxValue)] long FacultyId,[Range(1,10000)] int Capacity,
    [MaxLength(100)] SectionSeats[]? Sections=null,[Range(0,10000)] int MinimumIntake=0);

public sealed record ProposalDraft([Range(1,long.MaxValue)] long DepartmentId,
    [Range(1,long.MaxValue)] long AcademicYearId,[Range(1,long.MaxValue)] long BranchId,
    [Range(1,long.MaxValue)] long SemesterId,[Required,MaxLength(150)] string Title,
    DateTimeOffset OpensAt,DateTimeOffset ClosesAt,
    [Required,MinLength(1),MaxLength(50)] ProposalOption[] Options,int Revision=0,[MaxLength(100)] long[]? BranchIds=null);

public sealed record ProposalStep([Range(1,int.MaxValue)] int Revision,[MaxLength(1000)] string? Note=null,
    bool ApproveLowIntake=false,[MaxLength(50)] long[]? CancelSubjectIds=null);
public sealed record PreferenceInput([Required,MinLength(1),MaxLength(50)] long[] SubjectIds);

public enum ProposalRole { Head, Admin, Student }
public enum ProposalAction { Submit, Approve, Return, Reject, Publish, Allocate, Recalculate, Finalize }
public sealed record ProposalActor(long CollegeId,long UserId,ProposalRole Role);
public sealed record ProposalPage
{
    [Range(1,long.MaxValue)] public long? SectionId { get; init; }
    [Range(1,100000)] public int Page { get; init; }=1;
    [Range(1,100)] public int Size { get; init; }=50;
    [Range(1,long.MaxValue)] public long? DepartmentId { get; init; }
    [Range(1,long.MaxValue)] public long? AcademicYearId { get; init; }
}
public sealed record Ballot(long StudentId,long[] Rankings);
public sealed record Seat(long StudentId,long? SubjectId,int? WaitPosition);
