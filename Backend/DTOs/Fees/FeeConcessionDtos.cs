namespace BTech.DTOs.Fees;

public sealed class FeeConcessionQuery
{
    public string? Search { get; set; }
    public string? Status { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public sealed class FeeConcessionDto
{
    public long FeeAssignmentId { get; set; }
    public long StudentId { get; set; }
    public string StudentCode { get; set; } = "";
    public string StudentName { get; set; } = "";
    public long FeeStructureId { get; set; }
    public string FeeStructureCode { get; set; } = "";
    public string FeeStructureName { get; set; } = "";
    public long AcademicYearId { get; set; }
    public decimal AssignedAmount { get; set; }
    public decimal ConcessionAmount { get; set; }
    public decimal NetAmount { get; set; }
    public DateTime AssignedOn { get; set; }
    public string Status { get; set; } = "";
    public string? Remarks { get; set; }
}

public sealed class FeeConcessionPageDto
{
    public IReadOnlyList<FeeConcessionDto> Items { get; set; } = Array.Empty<FeeConcessionDto>();
    public int Page { get; set; }
    public int PageSize { get; set; }
    public long TotalCount { get; set; }
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)TotalCount / PageSize);
}
