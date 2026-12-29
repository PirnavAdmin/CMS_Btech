using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace CollegeManagement.API.Models;

// Read-only Canteen projection of the existing BTech users table.
// This does NOT replace BTech.Models.User or create an Inter Users table.
[Table("users")]
public sealed class User
{
    [Key]
    public int UserId { get; set; }
    public int? CollegeId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string EmployeeUserId { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }

    // These are populated from BTech students, campus_user_access, user_roles and roles.
    // They must never be EF Includes or mapped as Inter relationships.
    [NotMapped] public CanteenUserRole? Role { get; set; }
    [NotMapped] public CanteenUserStudent? Student { get; set; }
    [NotMapped] public CanteenUserStaff? Staff { get; set; }
}
public sealed class CanteenUserRole { public string RoleName { get; set; } = string.Empty; }
public sealed class CanteenUserStudent
{
    public int? CampusId { get; set; }
    public string? RollNo { get; set; }
    public string? AdmissionNo { get; set; }
}
public sealed class CanteenUserStaff
{
    public int? CampusId { get; set; }
    public string? EmployeeId { get; set; }
}
