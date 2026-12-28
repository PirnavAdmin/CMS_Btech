using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Placements;

public sealed class PlacementTrainingResourceForm
{
    [Required, StringLength(200)] public string Title { get; set; } = "";
    [Range(1, long.MaxValue)] public long CompanyId { get; set; }
    public long? DriveId { get; set; }
    [StringLength(150)] public string? JobRole { get; set; }
    [Required, StringLength(40)] public string Type { get; set; } = "";
    [StringLength(10000)] public string? Description { get; set; }
    [StringLength(30)] public string Visibility { get; set; } = "ALL_STUDENTS";
    [StringLength(2000)] public string? Link { get; set; }
    public IFormFile? File { get; set; }
}

public sealed class PlacementTrainingResourceDto
{
    public long ResourceId { get; init; }
    public long CompanyId { get; init; }
    public string CompanyName { get; init; } = "";
    public long? DriveId { get; init; }
    public string? DriveName { get; init; }
    public string Title { get; init; } = "";
    public string? JobRole { get; init; }
    public string Type { get; init; } = "";
    public string? Description { get; init; }
    public string Visibility { get; init; } = "ALL_STUDENTS";
    public string? Link { get; init; }
    public string? FileName { get; init; }
    public long? FileSize { get; init; }
    public string Status { get; init; } = "DRAFT";
    public DateTime CreatedAt { get; init; }
    public DateTime? UpdatedAt { get; init; }
}
