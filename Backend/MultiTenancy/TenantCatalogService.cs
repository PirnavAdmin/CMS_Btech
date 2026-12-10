using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace BTech.MultiTenancy;

public sealed record UserTenantDirectoryEntry(
    long DirectoryId,
    long CollegeId,
    string CollegeName,
    string DatabaseName,
    long TenantUserId,
    string? Email,
    string? EmployeeUserId,
    string? Mobile,
    string PrimaryRole,
    bool IsActive,
    string TenantStatus);

public interface ITenantCatalogService
{
    Task<TenantInfo?> GetTenantByCollegeIdAsync(long collegeId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TenantInfo>> GetAllTenantsAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TenantInfo>> GetAllActiveTenantsAsync(CancellationToken cancellationToken = default);
    void InvalidateTenantCache(long collegeId);

    Task<IReadOnlyList<UserTenantDirectoryEntry>> LookupUserTenantsAsync(string loginIdentifier, CancellationToken cancellationToken = default);
    Task<bool> IsSuperAdminIdentifierAsync(string loginIdentifier, CancellationToken cancellationToken = default);
    Task UpsertUserDirectoryAsync(
        long collegeId,
        long tenantUserId,
        string? email,
        string? employeeUserId,
        string? mobile,
        string? primaryRole,
        bool isActive,
        CancellationToken cancellationToken = default);
    Task DeactivateUserDirectoryAsync(long collegeId, long tenantUserId, CancellationToken cancellationToken = default);
    Task UpdateTenantStatusAsync(long collegeId, string status, CancellationToken cancellationToken = default);
}

public sealed class TenantCatalogService : ITenantCatalogService
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly IMemoryCache _cache;
    private readonly MultiTenancySettings _settings;

    public TenantCatalogService(
        IMasterConnectionFactory masterFactory,
        IMemoryCache cache,
        IOptions<MultiTenancySettings> settings)
    {
        _masterFactory = masterFactory;
        _cache = cache;
        _settings = settings.Value;
    }

    public async Task<TenantInfo?> GetTenantByCollegeIdAsync(long collegeId, CancellationToken cancellationToken = default)
    {
        var cacheKey = GetCacheKey(collegeId);
        if (_cache.TryGetValue(cacheKey, out TenantInfo? cached))
        {
            return cached;
        }

        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var tenant = await conn.QueryFirstOrDefaultAsync<TenantInfo>(
            new CommandDefinition(
                """
                SELECT
                    t.tenant_id AS TenantId,
                    t.college_id AS CollegeId,
                    t.organization_id AS OrganizationId,
                    t.college_name AS CollegeName,
                    t.college_code AS CollegeCode,
                    t.database_name AS DatabaseName,
                    t.database_host AS DatabaseHost,
                    t.database_port AS DatabasePort,
                    t.status AS Status,
                    t.schema_version AS SchemaVersion,
                    t.provisioned_at AS ProvisionedAt,
                    t.last_migrated_at AS LastMigratedAt
                FROM tenants t
                WHERE t.college_id = @CollegeId
                LIMIT 1;
                """,
                new { CollegeId = collegeId },
                cancellationToken: cancellationToken));

        if (tenant is not null)
        {
            _cache.Set(cacheKey, tenant, TimeSpan.FromSeconds(Math.Max(10, _settings.TenantCacheSeconds)));
        }

        return tenant;
    }

    public async Task<IReadOnlyList<TenantInfo>> GetAllTenantsAsync(CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var rows = await conn.QueryAsync<TenantInfo>(
            new CommandDefinition(
                """
                SELECT
                    t.tenant_id AS TenantId,
                    t.college_id AS CollegeId,
                    t.organization_id AS OrganizationId,
                    t.college_name AS CollegeName,
                    t.college_code AS CollegeCode,
                    t.database_name AS DatabaseName,
                    t.database_host AS DatabaseHost,
                    t.database_port AS DatabasePort,
                    t.status AS Status,
                    t.schema_version AS SchemaVersion,
                    t.provisioned_at AS ProvisionedAt,
                    t.last_migrated_at AS LastMigratedAt
                FROM tenants t
                ORDER BY t.college_id;
                """,
                cancellationToken: cancellationToken));

        return rows.ToList();
    }

    public async Task<IReadOnlyList<TenantInfo>> GetAllActiveTenantsAsync(CancellationToken cancellationToken = default)
    {
        var all = await GetAllTenantsAsync(cancellationToken);
        return all.Where(t => t.IsActive).ToList();
    }

    public void InvalidateTenantCache(long collegeId) => _cache.Remove(GetCacheKey(collegeId));

    public async Task<IReadOnlyList<UserTenantDirectoryEntry>> LookupUserTenantsAsync(
        string loginIdentifier,
        CancellationToken cancellationToken = default)
    {
        var trimmed = (loginIdentifier ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return Array.Empty<UserTenantDirectoryEntry>();
        }

        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var rows = await conn.QueryAsync<UserTenantDirectoryEntry>(
            new CommandDefinition(
                """
                SELECT
                    d.directory_id AS DirectoryId,
                    d.college_id AS CollegeId,
                    t.college_name AS CollegeName,
                    t.database_name AS DatabaseName,
                    d.tenant_user_id AS TenantUserId,
                    d.email AS Email,
                    d.employee_user_id AS EmployeeUserId,
                    d.mobile AS Mobile,
                    COALESCE(d.primary_role, '') AS PrimaryRole,
                    d.is_active AS IsActive,
                    t.status AS TenantStatus
                FROM user_tenant_directory d
                INNER JOIN tenants t ON t.college_id = d.college_id
                WHERE d.is_active = 1
                  AND (
                        (d.email IS NOT NULL AND LOWER(d.email) = LOWER(@Identifier))
                     OR (d.employee_user_id IS NOT NULL AND d.employee_user_id = @Identifier)
                     OR (d.mobile IS NOT NULL AND d.mobile = @Identifier)
                  )
                ORDER BY d.college_id;
                """,
                new { Identifier = trimmed },
                cancellationToken: cancellationToken));

        return rows.ToList();
    }

    public async Task<bool> IsSuperAdminIdentifierAsync(string loginIdentifier, CancellationToken cancellationToken = default)
    {
        var trimmed = (loginIdentifier ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return false;
        }

        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var found = await conn.ExecuteScalarAsync<int?>(
            new CommandDefinition(
                """
                SELECT 1
                FROM super_admins
                WHERE status = 1
                  AND deleted_at IS NULL
                  AND (
                        (email IS NOT NULL AND LOWER(email) = LOWER(@Identifier))
                     OR (employee_user_id IS NOT NULL AND employee_user_id = @Identifier)
                     OR (mobile IS NOT NULL AND mobile = @Identifier)
                  )
                LIMIT 1;
                """,
                new { Identifier = trimmed },
                cancellationToken: cancellationToken));

        return found == 1;
    }

    public async Task UpsertUserDirectoryAsync(
        long collegeId,
        long tenantUserId,
        string? email,
        string? employeeUserId,
        string? mobile,
        string? primaryRole,
        bool isActive,
        CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        await conn.ExecuteAsync(
            new CommandDefinition(
                """
                INSERT INTO user_tenant_directory
                    (college_id, tenant_user_id, email, employee_user_id, mobile, primary_role, is_active, created_at, updated_at)
                VALUES
                    (@CollegeId, @TenantUserId, @Email, @EmployeeUserId, @Mobile, @PrimaryRole, @IsActive, UTC_TIMESTAMP(), UTC_TIMESTAMP())
                ON DUPLICATE KEY UPDATE
                    email = VALUES(email),
                    employee_user_id = VALUES(employee_user_id),
                    mobile = VALUES(mobile),
                    primary_role = VALUES(primary_role),
                    is_active = VALUES(is_active),
                    updated_at = UTC_TIMESTAMP();
                """,
                new
                {
                    CollegeId = collegeId,
                    TenantUserId = tenantUserId,
                    Email = string.IsNullOrWhiteSpace(email) ? null : email.Trim(),
                    EmployeeUserId = string.IsNullOrWhiteSpace(employeeUserId) ? null : employeeUserId.Trim(),
                    Mobile = string.IsNullOrWhiteSpace(mobile) ? null : mobile.Trim(),
                    PrimaryRole = string.IsNullOrWhiteSpace(primaryRole) ? null : primaryRole.Trim(),
                    IsActive = isActive ? 1 : 0
                },
                cancellationToken: cancellationToken));
    }

    public async Task DeactivateUserDirectoryAsync(long collegeId, long tenantUserId, CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        await conn.ExecuteAsync(
            new CommandDefinition(
                """
                UPDATE user_tenant_directory
                SET is_active = 0, updated_at = UTC_TIMESTAMP()
                WHERE college_id = @CollegeId AND tenant_user_id = @TenantUserId;
                """,
                new { CollegeId = collegeId, TenantUserId = tenantUserId },
                cancellationToken: cancellationToken));
    }

    public async Task UpdateTenantStatusAsync(long collegeId, string status, CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        await conn.ExecuteAsync(
            new CommandDefinition(
                """
                UPDATE tenants
                SET status = @Status, updated_at = UTC_TIMESTAMP()
                WHERE college_id = @CollegeId;
                """,
                new { CollegeId = collegeId, Status = status.Trim().ToUpperInvariant() },
                cancellationToken: cancellationToken));

        InvalidateTenantCache(collegeId);
    }

    private static string GetCacheKey(long collegeId) => $"tenant_info:{collegeId}";
}
