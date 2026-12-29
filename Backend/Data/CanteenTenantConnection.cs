using BTech.MultiTenancy;
using MySqlConnector;

namespace BTech.Canteen.Data;

/// <summary>
/// Uses BTech's EXISTING tenant resolver; never uses master/default connection strings.
/// The tenant connection factory is selected by BTech before this code is called.
/// </summary>
public sealed class CanteenTenantConnection
{
    private readonly ITenantConnectionFactory _tenants;

    public CanteenTenantConnection(ITenantConnectionFactory tenants) =>
        _tenants = tenants ?? throw new ArgumentNullException(nameof(tenants));

    public MySqlConnection CreateConnection() => _tenants.CreateConnection();
}
