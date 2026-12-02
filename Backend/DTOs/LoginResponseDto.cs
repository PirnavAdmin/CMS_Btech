namespace BTech.DTOs
{
    public class LoginResponseDto
    {
        public string? Designation { get; set; }
        public string AccessToken { get; set; } = string.Empty;

        public string RefreshToken { get; set; } = string.Empty;

        public int ExpiresIn { get; set; }

        public DateTime AccessTokenExpiresAt { get; set; }

        public long UserId { get; set; }

        public long? CollegeId { get; set; }

        public string EmployeeUserId { get; set; } = string.Empty;

        public string FullName { get; set; } = string.Empty;

        public string? Email { get; set; }

        public string? Mobile { get; set; }

        public List<string> Roles { get; set; } = new();

        // REMEMBER ME
        public bool RememberMe { get; set; }

        public bool ProfileCompleted { get; set; }
        public bool AcademicYearRestricted { get; set; }
        public long[] AssignedAcademicYearIds { get; set; } = [];

        public bool MustChangePassword { get; set; }
    }
}
