using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed record TenantProvisioningResult(
    bool Success,
    long CollegeId,
    string DatabaseName,
    int ExecutedBatches,
    string Status,
    string? ErrorMessage = null);

public interface ITenantProvisioningService
{
    Task<TenantProvisioningResult> ProvisionTenantAsync(
        long collegeId,
        string collegeName,
        string? collegeCode = null,
        long? organizationId = null,
        string triggeredBy = "system",
        CancellationToken cancellationToken = default,
        bool seedCollegeRow = true);
}

public sealed class TenantProvisioningService : ITenantProvisioningService
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly ITenantCatalogService _catalogService;
    private readonly MultiTenancySettings _settings;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<TenantProvisioningService> _logger;

    public TenantProvisioningService(
        IMasterConnectionFactory masterFactory,
        ITenantCatalogService catalogService,
        IOptions<MultiTenancySettings> settings,
        IHostEnvironment environment,
        ILogger<TenantProvisioningService> logger)
    {
        _masterFactory = masterFactory;
        _catalogService = catalogService;
        _settings = settings.Value;
        _environment = environment;
        _logger = logger;
    }

    public async Task<TenantProvisioningResult> ProvisionTenantAsync(
        long collegeId,
        string collegeName,
        string? collegeCode = null,
        long? organizationId = null,
        string triggeredBy = "system",
        CancellationToken cancellationToken = default,
        bool seedCollegeRow = true)
    {
        var dbName = $"{_settings.TenantDatabasePrefix}{collegeId}";
        var templatePath = ResolveTemplatePath();
        if (!File.Exists(templatePath))
        {
            throw new FileNotFoundException($"Clean tenant template SQL not found at '{templatePath}'.", templatePath);
        }

        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);

        await masterConn.ExecuteAsync(
            new CommandDefinition(
                """
                INSERT INTO tenants
                    (college_id, organization_id, college_name, college_code, database_name, status, schema_version, created_at, updated_at)
                VALUES
                    (@CollegeId, @OrganizationId, @CollegeName, @CollegeCode, @DatabaseName, 'PROVISIONING', 'v1.0.0', UTC_TIMESTAMP(), UTC_TIMESTAMP())
                ON DUPLICATE KEY UPDATE
                    organization_id = COALESCE(VALUES(organization_id), organization_id),
                    college_name = VALUES(college_name),
                    college_code = COALESCE(VALUES(college_code), college_code),
                    status = 'PROVISIONING',
                    updated_at = UTC_TIMESTAMP();
                """,
                new { CollegeId = collegeId, OrganizationId = organizationId, CollegeName = collegeName, CollegeCode = collegeCode, DatabaseName = dbName },
                cancellationToken: cancellationToken));

        var jobId = await masterConn.ExecuteScalarAsync<long>(
            new CommandDefinition(
                """
                INSERT INTO tenant_provisioning_jobs
                    (college_id, database_name, job_type, status, triggered_by, started_at)
                VALUES
                    (@CollegeId, @DatabaseName, 'PROVISION_NEW_TENANT', 'RUNNING', @TriggeredBy, UTC_TIMESTAMP());
                SELECT LAST_INSERT_ID();
                """,
                new { CollegeId = collegeId, DatabaseName = dbName, TriggeredBy = triggeredBy },
                cancellationToken: cancellationToken));

        try
        {
            // Create target database
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    $"CREATE DATABASE IF NOT EXISTS `{dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;",
                    cancellationToken: cancellationToken));

            // Execute clean template DDL + 443 SPs + system seeds
            var sqlContent = await File.ReadAllTextAsync(templatePath, cancellationToken);
            var scriptConnBuilder = new MySqlConnectionStringBuilder(_masterFactory.BuildDatabaseConnectionString(dbName))
            {
                AllowUserVariables = true
            };
            await using var tenantConn = new MySqlConnection(scriptConnBuilder.ConnectionString);
            await tenantConn.OpenAsync(cancellationToken);

            var batches = await SqlScriptExecutor.ExecuteScriptAsync(tenantConn, sqlContent, stripDatabaseSwitch: true, cancellationToken: cancellationToken);

            // Remove platform SUPER_ADMIN assignments from tenant DB so SuperAdmins live exclusively in cms_btech_master
            await tenantConn.ExecuteAsync(
                new CommandDefinition(
                    """
                    DELETE ur FROM user_roles ur
                    INNER JOIN roles r ON r.role_id = ur.role_id
                    WHERE UPPER(REPLACE(REPLACE(TRIM(r.role_code), ' ', '_'), '-', '_')) IN ('SUPER_ADMIN', 'SUPERADMIN');
                    """,
                    cancellationToken: cancellationToken));

            if (seedCollegeRow)
            {
                // Ensure college row exists in tenant DB so users.college_id FK succeeds
                await tenantConn.ExecuteAsync(
                    new CommandDefinition(
                        """
                        INSERT IGNORE INTO colleges (college_id, college_name, college_code, status, created_at, updated_at)
                        VALUES (@CollegeId, @CollegeName, COALESCE(@CollegeCode, CONCAT('COL', @CollegeId)), 1, UTC_TIMESTAMP(), UTC_TIMESTAMP());
                        """,
                        new { CollegeId = collegeId, CollegeName = collegeName, CollegeCode = collegeCode },
                        cancellationToken: cancellationToken));
            }

            var checksum = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(sqlContent)));

            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    """
                    UPDATE tenants
                    SET status = 'ACTIVE',
                        provisioned_at = COALESCE(provisioned_at, UTC_TIMESTAMP()),
                        updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId;

                    INSERT INTO tenant_schema_history
                        (college_id, database_name, script_name, checksum, status, applied_at)
                    VALUES
                        (@CollegeId, @DatabaseName, @ScriptName, @Checksum, 'APPLIED', UTC_TIMESTAMP());

                    UPDATE tenant_provisioning_jobs
                    SET status = 'COMPLETED',
                        completed_at = UTC_TIMESTAMP()
                    WHERE job_id = @JobId;
                    """,
                    new
                    {
                        CollegeId = collegeId,
                        DatabaseName = dbName,
                        ScriptName = Path.GetFileName(templatePath),
                        Checksum = checksum,
                        JobId = jobId
                    },
                    cancellationToken: cancellationToken));

            _catalogService.InvalidateTenantCache(collegeId);
            _logger.LogInformation("Provisioned tenant database {DatabaseName} for college {CollegeId} ({Batches} batches).", dbName, collegeId, batches);
            return new TenantProvisioningResult(true, collegeId, dbName, batches, "ACTIVE");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to provision tenant database {DatabaseName} for college {CollegeId}.", dbName, collegeId);
            await masterConn.ExecuteAsync(
                new CommandDefinition(
                    """
                    UPDATE tenants SET status = 'FAILED', updated_at = UTC_TIMESTAMP() WHERE college_id = @CollegeId;
                    UPDATE tenant_provisioning_jobs SET status = 'FAILED', error_message = @Err, completed_at = UTC_TIMESTAMP() WHERE job_id = @JobId;
                    """,
                    new { CollegeId = collegeId, Err = ex.Message, JobId = jobId },
                    cancellationToken: CancellationToken.None));
            _catalogService.InvalidateTenantCache(collegeId);
            return new TenantProvisioningResult(false, collegeId, dbName, 0, "FAILED", ex.Message);
        }
    }

    private string ResolveTemplatePath()
    {
        if (Path.IsPathRooted(_settings.CleanTemplateSqlPath))
        {
            return _settings.CleanTemplateSqlPath;
        }

        var fromContentRoot = Path.Combine(_environment.ContentRootPath, _settings.CleanTemplateSqlPath);
        if (File.Exists(fromContentRoot))
        {
            return fromContentRoot;
        }

        return Path.Combine(AppContext.BaseDirectory, _settings.CleanTemplateSqlPath);
    }
}
