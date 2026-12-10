using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.MultiTenancy;

public interface IMasterConnectionFactory
{
    string GetConnectionString();
    MySqlConnection CreateConnection();
    Task<MySqlConnection> OpenConnectionAsync(CancellationToken cancellationToken = default);
    string BuildDatabaseConnectionString(string databaseName, string? host = null, int? port = null, uint? maxPoolSize = null);
}

public sealed class MasterConnectionFactory : IMasterConnectionFactory
{
    private readonly IConfiguration _configuration;
    private readonly MultiTenancySettings _settings;

    public MasterConnectionFactory(
        IConfiguration configuration,
        IOptions<MultiTenancySettings> settings)
    {
        _configuration = configuration;
        _settings = settings.Value;
    }

    public string GetConnectionString()
    {
        var masterConn = _configuration.GetConnectionString("MasterConnection");
        if (!string.IsNullOrWhiteSpace(masterConn))
        {
            return masterConn;
        }

        var defaultConn = _configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Neither MasterConnection nor DefaultConnection is configured.");

        if (!_settings.Enabled)
        {
            return defaultConn;
        }

        var builder = new MySqlConnectionStringBuilder(defaultConn)
        {
            Database = _settings.MasterDatabase
        };
        return builder.ConnectionString;
    }

    public MySqlConnection CreateConnection() => new(GetConnectionString());

    public async Task<MySqlConnection> OpenConnectionAsync(CancellationToken cancellationToken = default)
    {
        var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    public string BuildDatabaseConnectionString(string databaseName, string? host = null, int? port = null, uint? maxPoolSize = null)
    {
        var baseConn = GetConnectionString();
        var builder = new MySqlConnectionStringBuilder(baseConn)
        {
            Database = databaseName,
            Pooling = true,
            MaximumPoolSize = maxPoolSize ?? _settings.MaxPoolSizePerTenant
        };

        if (!string.IsNullOrWhiteSpace(host))
        {
            builder.Server = host;
        }

        if (port is > 0)
        {
            builder.Port = (uint)port.Value;
        }

        return builder.ConnectionString;
    }
}
