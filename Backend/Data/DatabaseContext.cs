using System;
using System.Data;
using BTech.MultiTenancy;
using MySqlConnector;

namespace CollegeManagement.API.Data;

/// <summary>
/// Compatibility adapter for copied Canteen Dapper repositories.
/// Uses only the tenant already resolved by the BTech backend.
/// NEVER falls back to a default/master connection string.
/// </summary>
public sealed class DatabaseContext
{
    private readonly ITenantConnectionFactory _tenantConnections;

    public DatabaseContext(ITenantConnectionFactory tenantConnections)
        => _tenantConnections = tenantConnections ?? throw new ArgumentNullException(nameof(tenantConnections));

    public MySqlConnection CreateConnection() => _tenantConnections.CreateConnection();
}
