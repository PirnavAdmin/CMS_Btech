namespace BTech.MultiTenancy;

public interface ITenantContext
{
    bool IsResolved { get; }
    bool IsMasterScope { get; }
    long? CollegeId { get; }
    string? DatabaseName { get; }
    TenantInfo? CurrentTenant { get; }

    void SetTenant(TenantInfo tenant);
    void SetMasterScope();
    void Clear();
}

public sealed class TenantContext : ITenantContext
{
    public bool IsResolved => CurrentTenant is not null;
    public bool IsMasterScope { get; private set; }
    public long? CollegeId => CurrentTenant?.CollegeId;
    public string? DatabaseName => CurrentTenant?.DatabaseName;
    public TenantInfo? CurrentTenant { get; private set; }

    public void SetTenant(TenantInfo tenant)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        CurrentTenant = tenant;
        IsMasterScope = false;
    }

    public void SetMasterScope()
    {
        CurrentTenant = null;
        IsMasterScope = true;
    }

    public void Clear()
    {
        CurrentTenant = null;
        IsMasterScope = false;
    }
}
