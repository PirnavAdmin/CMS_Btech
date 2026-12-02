namespace BTech.DTOs.Sections
{
    public class AssignClassTeacherRequestDto
    {
        public long EmployeeProfileId { get; set; }
    }

    public class ClassTeacherDto
    {
        public long SectionId { get; set; }
        public string SectionName { get; set; } = string.Empty;
        public long? EmployeeProfileId { get; set; }
        public long? UserId { get; set; }
        public string? EmployeeUserId { get; set; }
        public string? FullName { get; set; }
        public string? DepartmentName { get; set; }
        public string? Designation { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
    }

    public class ClassTeacherCandidateDto
    {
        public long FacultyId { get; set; }
        public long EmployeeProfileId { get; set; }
        public long UserId { get; set; }
        public string EmployeeUserId { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string? DepartmentName { get; set; }
        public string? Designation { get; set; }
        public string? Email { get; set; }
        public string? Mobile { get; set; }
    }

    public class SectionCapacityDto
    {
        public long SectionId { get; set; }
        public string SectionName { get; set; } = string.Empty;
        public int Capacity { get; set; }
        public int AssignedStudents { get; set; }
        public int AvailableSeats { get; set; }
        public bool IsFull { get; set; }
    }

    public class StudentCandidateDto
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public string StudentCode { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public long CollegeId { get; set; }
        public long? CourseId { get; set; }
        public long? BranchId { get; set; }
        public long AcademicYearId { get; set; }
    }

    public class SectionStudentDto
    {
        public long AssignmentId { get; set; }
        public long SectionId { get; set; }
        public long StudentId { get; set; }
        public string StudentCode { get; set; } = string.Empty;
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public DateTime AssignedAt { get; set; }
        public long? AssignedBy { get; set; }
    }

    public class AssignStudentsRequestDto
    {
        public List<long> StudentIds { get; set; } = new();
    }

    public class AssignStudentsResultDto
    {
        public long SectionId { get; set; }
        public int Capacity { get; set; }
        public int PreviouslyAssigned { get; set; }
        public int NewlyAssigned { get; set; }
        public int TotalAssigned { get; set; }
        public int AvailableSeats { get; set; }
    }

    public class AutoAllocateSectionsRequestDto
    {
        public long AcademicYearId { get; set; }
        public long CourseId { get; set; }
        public long BranchId { get; set; }
        public long? SemesterId { get; set; }
        public string SortBy { get; set; } = "surname";
        public string? RollPrefix { get; set; }
        public bool AllowPartial { get; set; } = false;
    }

    public class AutoAllocatePreviewItemDto
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public string StudentName { get; set; } = string.Empty;
        public string Surname { get; set; } = string.Empty;
        public string CurrentStudentCode { get; set; } = string.Empty;
        public long TargetSectionId { get; set; }
        public string TargetSectionName { get; set; } = string.Empty;
        public string ProposedRollNumber { get; set; } = string.Empty;
        public string LoginId { get; set; } = string.Empty;
        public string InitialPasswordPolicy { get; set; } = string.Empty;
    }

    public class AutoAllocateSectionBucketDto
    {
        public long SectionId { get; set; }
        public string SectionName { get; set; } = string.Empty;
        public int Capacity { get; set; }
        public int PreviouslyAssigned { get; set; }
        public int ProposedAssignments { get; set; }
        public int RemainingSeatsAfter { get; set; }
    }

    public class AutoAllocateSectionsPreviewDto
    {
        public long CollegeId { get; set; }
        public long AcademicYearId { get; set; }
        public string AcademicYearName { get; set; } = string.Empty;
        public long CourseId { get; set; }
        public string CourseName { get; set; } = string.Empty;
        public long BranchId { get; set; }
        public string BranchCode { get; set; } = string.Empty;
        public string BranchName { get; set; } = string.Empty;
        public int BranchIntake { get; set; }
        public int TotalApprovedStudents { get; set; }
        public int AlreadyAllocatedStudents { get; set; }
        public int EligibleUnassignedCount { get; set; }
        public bool IsIntakeComplete { get; set; }
        public string SortBy { get; set; } = "surname";
        public string RollPrefix { get; set; } = string.Empty;
        public bool CanExecute { get; set; }
        public string? BlockingReason { get; set; }
        public List<AutoAllocateSectionBucketDto> Sections { get; set; } = new();
        public List<AutoAllocatePreviewItemDto> Allocations { get; set; } = new();
    }

    public class AutoAllocateSectionsResultDto
    {
        public long CollegeId { get; set; }
        public string BranchCode { get; set; } = string.Empty;
        public string SortBy { get; set; } = "surname";
        public int AllocatedCount { get; set; }
        public int CredentialsProvisionedCount { get; set; }
        public int CredentialsPreservedCount { get; set; }
        public List<AutoAllocateSectionBucketDto> Sections { get; set; } = new();
        public List<AutoAllocatePreviewItemDto> Allocations { get; set; } = new();
    }
}
