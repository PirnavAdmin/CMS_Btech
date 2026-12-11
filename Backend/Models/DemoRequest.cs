using System.ComponentModel.DataAnnotations.Schema;

namespace BTech.Models
{
    [Table("demo_requests")]
    public class DemoRequest
    {
        [Column("demo_request_id")]
        public long DemoRequestId { get; set; }

        [Column("full_name")]
        public string FullName { get; set; } = string.Empty;

        [Column("email")]
        public string Email { get; set; } = string.Empty;

        [Column("mobile")]
        public string Mobile { get; set; } = string.Empty;

        [Column("institution_name")]
        public string InstitutionName { get; set; } = string.Empty;

        [Column("role")]
        public string Role { get; set; } = string.Empty;

        [Column("city")]
        public string? City { get; set; }

        [Column("state")]
        public string? State { get; set; }

        [Column("number_of_students")]
        public int? NumberOfStudents { get; set; }

        [Column("agree_to_contact")]
        public bool AgreeToContact { get; set; }

        [Column("status")]
        public string Status { get; set; } = "PENDING";

        [Column("demo_date")]
        public DateTime? DemoDate { get; set; }

        [Column("demo_time")]
        public TimeSpan? DemoTime { get; set; }

        [Column("remarks")]
        public string? Remarks { get; set; }

        [Column("created_at")]
        public DateTime CreatedAt { get; set; }

        [Column("updated_at")]
        public DateTime? UpdatedAt { get; set; }

        [Column("reviewed_by")]
        public long? ReviewedBy { get; set; }

        [Column("reviewed_at")]
        public DateTime? ReviewedAt { get; set; }

        [Column("is_active")]
        public bool IsActive { get; set; } = true;

        [Column("is_deleted")]
        public bool IsDeleted { get; set; } = false;
    }
}
