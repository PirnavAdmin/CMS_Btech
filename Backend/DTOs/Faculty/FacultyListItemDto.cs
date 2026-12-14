
namespace BTech.DTOs.Faculty
{
    public class FacultyListItemDto
    {
        public long FacultyId { get; set; }

        public long UserId { get; set; }

        public long? EmployeeProfileId { get; set; }

        public long CollegeId { get; set; }

        public long DepartmentId { get; set; }

        public string FacultyCode { get; set; } = string.Empty;

        public string FacultyName { get; set; } = string.Empty;

        public string? Designation { get; set; }

        public string? Qualification { get; set; }

        public string? Specialization { get; set; }

        public decimal ExperienceYears { get; set; }

        public string? EmploymentType { get; set; }

        public DateTime? DateOfJoining { get; set; }

        public string? OfficialEmail { get; set; }

        public string? Mobile { get; set; }

        public byte IsHod { get; set; }

        public byte Status { get; set; }

        public string? EmployeeUserId { get; set; }

        public string? UserFullName { get; set; }

        public string? UserEmail { get; set; }

        public string? UserMobile { get; set; }

        public string? DepartmentCode { get; set; }

        public string? DepartmentName { get; set; }

        public bool MustChangePassword { get; set; }

        public string AccountStatus { get; set; } = string.Empty;

        public string InvitationStatus { get; set; } = string.Empty;

        public string EmailStatus { get; set; } = string.Empty;

        public DateTime? LastEmailAttempt { get; set; }

        public DateTime? ExpiresAt { get; set; }

        public int AttemptCount { get; set; }

        public int RetryAfterSeconds { get; set; }

        public bool CanResendRegistrationEmail { get; set; }
    }
}