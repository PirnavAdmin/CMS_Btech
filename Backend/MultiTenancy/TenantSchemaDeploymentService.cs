using System.Security.Cryptography;
using System.Text;
using Dapper;
using MySqlConnector;

namespace BTech.MultiTenancy;

public sealed record SchemaSyncOutcome(long CollegeId, string DatabaseName, bool Success, int ScriptsApplied, string? ErrorMessage = null);

public sealed partial class TenantSchemaDeploymentService
{
    private readonly IMasterConnectionFactory _masterFactory;
    private readonly ITenantCatalogService _catalogService;
    private readonly ILogger<TenantSchemaDeploymentService> _logger;
    private readonly MultiTenancySettings _settings;
    private readonly IHostEnvironment _environment;

    public TenantSchemaDeploymentService(
        IMasterConnectionFactory masterFactory,
        ITenantCatalogService catalogService,
        ILogger<TenantSchemaDeploymentService> logger,
        Microsoft.Extensions.Options.IOptions<MultiTenancySettings> settings,
        IHostEnvironment environment)
    {
        _masterFactory = masterFactory;
        _catalogService = catalogService;
        _logger = logger;
        _settings = settings.Value;
        _environment = environment;
    }

    public async Task<IReadOnlyList<SchemaSyncOutcome>> SyncAllActiveTenantsAsync(
        string? scriptPathOrFolder = null,
        CancellationToken cancellationToken = default)
    {
        var tenants = await _catalogService.GetAllActiveTenantsAsync(cancellationToken);
        var results = new List<SchemaSyncOutcome>();

        var scriptFiles = ResolveScriptFiles(scriptPathOrFolder);
        await using var masterConn = await _masterFactory.OpenConnectionAsync(cancellationToken);

        foreach (var tenant in tenants)
        {
            var appliedCount = 0;
            try
            {
                var connBuilder = new MySqlConnectionStringBuilder(
                    _masterFactory.BuildDatabaseConnectionString(tenant.DatabaseName, tenant.DatabaseHost, tenant.DatabasePort))
                {
                    AllowUserVariables = true
                };
                await using var tenantConn = new MySqlConnection(connBuilder.ConnectionString);
                await tenantConn.OpenAsync(cancellationToken);

                foreach (var scriptFile in scriptFiles)
                {
                    var scriptName = Path.GetFileName(scriptFile);
                    var content = await File.ReadAllTextAsync(scriptFile, cancellationToken);
                    var checksum = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content)));

                    var alreadyApplied = await masterConn.ExecuteScalarAsync<int>(
                        new CommandDefinition(
                            """
                            SELECT COUNT(*) FROM tenant_schema_history
                            WHERE college_id = @CollegeId AND script_name = @ScriptName AND checksum = @Checksum AND status = 'APPLIED';
                            """,
                            new { tenant.CollegeId, ScriptName = scriptName, Checksum = checksum },
                            cancellationToken: cancellationToken));

                    if (alreadyApplied > 0)
                    {
                        continue;
                    }

                    await SqlScriptExecutor.ExecuteScriptAsync(tenantConn, content, stripDatabaseSwitch: true, cancellationToken: cancellationToken);
                    await masterConn.ExecuteAsync(
                        new CommandDefinition(
                            """
                            INSERT INTO tenant_schema_history (college_id, database_name, script_name, checksum, status, applied_at)
                            VALUES (@CollegeId, @DatabaseName, @ScriptName, @Checksum, 'APPLIED', UTC_TIMESTAMP());
                            """,
                            new { tenant.CollegeId, tenant.DatabaseName, ScriptName = scriptName, Checksum = checksum },
                            cancellationToken: cancellationToken));
                    appliedCount++;
                }

                results.Add(new SchemaSyncOutcome(tenant.CollegeId, tenant.DatabaseName, true, appliedCount));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Schema sync failed for tenant {DatabaseName} (CollegeId={CollegeId}).", tenant.DatabaseName, tenant.CollegeId);
                results.Add(new SchemaSyncOutcome(tenant.CollegeId, tenant.DatabaseName, false, appliedCount, ex.Message));
            }
        }

        return results;
    }

    private static List<string> ResolveScriptFiles(string? scriptPathOrFolder)
    {
        if (string.IsNullOrWhiteSpace(scriptPathOrFolder))
        {
            return new List<string>();
        }

        if (File.Exists(scriptPathOrFolder))
        {
            return new List<string> { scriptPathOrFolder };
        }

        if (Directory.Exists(scriptPathOrFolder))
        {
            return Directory.GetFiles(scriptPathOrFolder, "*.sql", SearchOption.TopDirectoryOnly)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        return new List<string>();
    }
}
