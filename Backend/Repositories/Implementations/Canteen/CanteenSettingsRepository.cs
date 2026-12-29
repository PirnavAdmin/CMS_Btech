using System;
using System.Threading.Tasks;
using BTech.MultiTenancy;
using CollegeManagement.API.Models.Canteen;
using CollegeManagement.API.Repositories.Interfaces.Canteen;
using Dapper;

namespace CollegeManagement.API.Repositories.Implementations.Canteen;

/// <summary>All queries use the authenticated tenant's DB; no master-db fallback.</summary>
public sealed class CanteenSettingsRepository : ICanteenSettingsRepository
{
    private readonly ITenantConnectionFactory _factory;
    public CanteenSettingsRepository(ITenantConnectionFactory factory) => _factory = factory;

    public async Task<CanteenSetting?> GetSettingAsync(int campusId, string category, string key)
    {
        if (campusId <= 0) throw new ArgumentOutOfRangeException(nameof(campusId));
        await using var c = _factory.CreateConnection();
        return await c.QuerySingleOrDefaultAsync<CanteenSetting>(
            "SELECT * FROM CanteenSettings WHERE CampusId=@campusId AND Category=@category AND SettingKey=@key LIMIT 1",
            new { campusId, category, key });
    }

    public async Task<CanteenSetting> SaveSettingAsync(CanteenSetting setting)
    {
        ArgumentNullException.ThrowIfNull(setting);
        if (setting.CampusId <= 0 || setting.CollegeId <= 0)
            throw new UnauthorizedAccessException("Valid college and campus scope is required.");
        await using var c = _factory.CreateConnection();
        await c.ExecuteAsync(@"
            INSERT INTO CanteenSettings(CollegeId,CampusId,Category,SettingKey,SettingValueJson,UpdatedAt)
            VALUES (@CollegeId,@CampusId,@Category,@SettingKey,@SettingValueJson,UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                SettingValueJson=IF(CollegeId=VALUES(CollegeId),VALUES(SettingValueJson),SettingValueJson),
                UpdatedAt=IF(CollegeId=VALUES(CollegeId),UTC_TIMESTAMP(),UpdatedAt)", setting);
        return await c.QuerySingleAsync<CanteenSetting>(
            @"SELECT * FROM CanteenSettings WHERE CollegeId=@CollegeId AND CampusId=@CampusId
                 AND Category=@Category AND SettingKey=@SettingKey LIMIT 1", setting);
    }
}
