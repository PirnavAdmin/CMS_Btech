namespace BTech.MultiTenancy;

public sealed class TenantInfo
{
    public long TenantId { get; set; }
    public long CollegeId { get; set; }
    public long? OrganizationId { get; set; }
    public string CollegeName { get; set; } = string.Empty;
    public string? CollegeCode { get; set; }
    public string DatabaseName { get; set; } = string.Empty;
    public string? DatabaseHost { get; set; }
    public int? DatabasePort { get; set; }
    public string Status { get; set; } = "ACTIVE";
    public string? SchemaVersion { get; set; }
    public DateTime? ProvisionedAt { get; set; }
    public DateTime? LastMigratedAt { get; set; }

    public bool IsActive =>
        string.Equals(Status, "ACTIVE", StringComparison.OrdinalIgnoreCase);
}

public sealed class TenantNotResolvedException : InvalidOperationException
{
    public TenantNotResolvedException(string message) : base(message) { }
}

public sealed class TenantSuspendedException : InvalidOperationException
{
    public TenantSuspendedException(string message) : base(message) { }
}

public sealed class TenantAccessDeniedException : UnauthorizedAccessException
{
    public TenantAccessDeniedException(string message) : base(message) { }
}
