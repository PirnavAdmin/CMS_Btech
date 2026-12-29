using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.LabAssistant;

public static class LabAssistantUploadLimits
{
    public const int PhotoBytes = 2 * 1024 * 1024;
    public const int MultipartRequestBytes = PhotoBytes + 65536;
}

public sealed record QuantityInput([Range(1, 100000)] int Quantity);
public sealed record StockRequestInput([Range(1, 100000)] int Quantity, [Required, StringLength(1000)] string Reason);
public sealed record MaintenanceInput([Range(typeof(long), "1", "9223372036854775807")] long EquipmentId, [Required] string Priority,
    [Required, StringLength(2000)] string Description, IFormFile? Photo);

public sealed record EquipmentInput(
    [Range(typeof(long), "1", "9223372036854775807")] long ClassroomId,
    [Required, StringLength(60)] string AssetCode,
    [Required, StringLength(160)] string Name,
    [StringLength(100)] string? Brand,
    [StringLength(100)] string? Model,
    [StringLength(100)] string? Serial,
    [Range(1, 100000)] int Quantity,
    [StringLength(40)] string Condition = "Good",
    [StringLength(40)] string Availability = "Available"
);
public sealed record PracticalInput(DateTime Date, [Required, MaxLength(100)] string[] Checked,
    [StringLength(1000)] string? Remarks = null, bool? Completed = null);
public sealed record InspectionInput([Range(typeof(long), "1", "9223372036854775807")] long ClassroomId, [Required] string Period,
    [Required, StringLength(50000)] string Results, IFormFile? Photo);
public sealed record InspectionResult(long ItemId, string Status, string? Note);

public sealed record LabPhoto(string ContentType, byte[] Bytes);

public sealed class LaboratoryDto
{
    public long Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Room { get; init; } = string.Empty;
    public int? Capacity { get; init; }
    public string? Block { get; init; }
    public string? Floor { get; init; }
    public string Availability { get; init; } = string.Empty;
}

public sealed class LabEquipmentDto
{
    public long Id { get; init; }
    public string AssetCode { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Brand { get; init; } = string.Empty;
    public string Model { get; init; } = string.Empty;
    public string Serial { get; init; } = string.Empty;
    public uint Quantity { get; init; }
    public string Location { get; init; } = string.Empty;
    public string Condition { get; init; } = string.Empty;
    public string Availability { get; init; } = string.Empty;
    public string Source { get; init; } = "Lab";
    public long? AssignmentId { get; init; }
}

public sealed class LabStockDto
{
    public long Id { get; init; }
    public long ClassroomId { get; init; }
    public string Item { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public uint Available { get; init; }
    public uint Used { get; init; }
    public uint Minimum { get; init; }
    public string Status { get; init; } = string.Empty;
}

public sealed class LabStockRequestDto
{
    public long Id { get; init; }
    public string Item { get; init; } = string.Empty;
    public uint Quantity { get; init; }
    public string Reason { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public DateTime Requested { get; init; }
}

public sealed class LabMaintenanceDto
{
    public long Id { get; init; }
    public long EquipmentId { get; init; }
    public string Item { get; init; } = string.Empty;
    public string Lab { get; init; } = string.Empty;
    public string Priority { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public DateTime Reported { get; init; }
    public string Status { get; init; } = string.Empty;
    public string? Technician { get; init; }
    public string? Resolution { get; init; }
    public bool HasImage { get; init; }
}

public sealed class LabSafetyItemDto
{
    public long Id { get; init; }
    public long ClassroomId { get; init; }
    public string Item { get; init; } = string.Empty;
    public string Area { get; init; } = string.Empty;
}

public sealed class LabSafetyHistoryDto
{
    public long Id { get; init; }
    public long ClassroomId { get; init; }
    public DateTime Date { get; init; }
    public string Period { get; init; } = string.Empty;
    public long InspectorId { get; init; }
    public string Status { get; init; } = string.Empty;
    public int Items { get; init; }
    public bool HasEvidence { get; init; }
}

public sealed record LabSessionDto(long Id, string Date, long? ClassroomId, string Day, string Time,
    TimeSpan StartTime, TimeSpan EndTime, string Subject, string Batch, string Faculty, string? Lab, int Students, string Status);

public sealed record LabPracticalDto(long Id, string Date, long? ClassroomId, string Subject, string Batch,
    string Faculty, string? Lab, string Time, int Students, int RequiredSystems, string[] Materials,
    string[] Checklist, string[] Checked, string Status, string Remarks);

public sealed record LabWorkspaceDto(IEnumerable<LaboratoryDto> Laboratories, IReadOnlyList<LabSessionDto> Timetable,
    IEnumerable<LabEquipmentDto> Equipment, IEnumerable<LabStockDto> Stock, IEnumerable<LabStockRequestDto> StockRequests,
    IEnumerable<LabMaintenanceDto> Maintenance, IReadOnlyList<LabPracticalDto> Practicals,
    IEnumerable<LabSafetyItemDto> Safety, IEnumerable<LabSafetyHistoryDto> SafetyHistory);

public sealed record LabSavedDto(long Id, string Status);
public sealed record LabUsageDto(long Id);
public sealed record LabChecklistDto(long Id, string[] Checked);
public sealed record LabInspectionDetailsDto(long Id, long ClassroomId, DateTime Date, long InspectorId,
    string Period, string Status, bool HasEvidence, System.Text.Json.JsonElement Results);
