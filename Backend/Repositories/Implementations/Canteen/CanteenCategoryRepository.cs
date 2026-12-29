using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Threading.Tasks;
using BTech.MultiTenancy;
using CollegeManagement.API.Models.Canteen;
using CollegeManagement.API.Repositories.Interfaces.Canteen;
using Dapper;

namespace CollegeManagement.API.Repositories.Implementations.Canteen;

/// <summary>
/// BTech-native Dapper replacement for the imported Inter category repository.
/// Eliminates BOTH AppDbContext and DatabaseContext dependencies in this file.
/// Do not copy alongside the old class; REPLACE only the original canteen file.
/// </summary>
public sealed class CanteenCategoryRepository : ICanteenCategoryRepository
{
    private readonly ITenantConnectionFactory _tenants;
    public CanteenCategoryRepository(ITenantConnectionFactory tenants) =>
        _tenants = tenants ?? throw new ArgumentNullException(nameof(tenants));

    public async Task<IEnumerable<CanteenCategory>> GetAllAsync(int campusId)
    {
        await using var db = _tenants.CreateConnection();
        return (await db.QueryAsync<CanteenCategory>(
            "SELECT * FROM CanteenCategories WHERE CampusId=@campusId ORDER BY DisplayOrder, Name",
            new { campusId })).AsList();
    }

    public async Task<CanteenCategory?> GetByIdAsync(int id, int campusId)
    {
        await using var db = _tenants.CreateConnection();
        return await db.QuerySingleOrDefaultAsync<CanteenCategory>(
            "SELECT * FROM CanteenCategories WHERE CategoryId=@id AND CampusId=@campusId LIMIT 1",
            new { id, campusId });
    }

    public async Task<bool> ExistsByNameAsync(string name, int campusId, int? excludeId = null)
    {
        await using var db = _tenants.CreateConnection();
        return await db.ExecuteScalarAsync<long>(
            @"SELECT COUNT(*) FROM CanteenCategories
               WHERE CampusId=@campusId AND LOWER(Name)=LOWER(@name)
                 AND (@excludeId IS NULL OR CategoryId<>@excludeId)",
            new { name = name.Trim(), campusId, excludeId }) > 0;
    }

    public async Task<CanteenCategory> CreateAsync(CanteenCategory category)
    {
        await using var db = _tenants.CreateConnection();
        await db.OpenAsync();
        // A college-only installation may not have campuses; it uses CampusId=0.
        var campusOk = await db.ExecuteScalarAsync<int>(
            @"SELECT CASE
               WHEN @CampusId = 0 AND NOT EXISTS
                 (SELECT 1 FROM campuses WHERE college_id=@CollegeId AND status=1 AND deleted_at IS NULL)
               THEN 1
               WHEN EXISTS (SELECT 1 FROM campuses WHERE campus_id=@CampusId
                 AND college_id=@CollegeId AND status=1 AND deleted_at IS NULL) THEN 1
               ELSE 0 END",
            new { category.CampusId, category.CollegeId });
        if (campusOk != 1) throw new UnauthorizedAccessException("Invalid college/campus scope for canteen category.");
        category.CategoryId = await db.ExecuteScalarAsync<int>(
            @"INSERT INTO CanteenCategories
                (CollegeId, CampusId, Name, Description, DisplayOrder, Status)
              VALUES (@CollegeId, @CampusId, @Name, @Description, @DisplayOrder, @Status);
              SELECT LAST_INSERT_ID();", category);
        return category;
    }

    public async Task<CanteenCategory> UpdateAsync(CanteenCategory category)
    {
        await using var db = _tenants.CreateConnection();
        var count = await db.ExecuteAsync(
            @"UPDATE CanteenCategories
                 SET Name=@Name, Description=@Description,
                     DisplayOrder=@DisplayOrder, Status=@Status, UpdatedAt=UTC_TIMESTAMP()
               WHERE CategoryId=@CategoryId AND CampusId=@CampusId AND CollegeId=@CollegeId", category);
        if (count != 1) throw new KeyNotFoundException("Canteen category not found in selected tenant/campus.");
        category.UpdatedAt = DateTime.UtcNow;
        return category;
    }

    public async Task<bool> DeleteAsync(int id, int campusId)
    {
        await using var db = _tenants.CreateConnection();
        await db.OpenAsync();
        await using var tx = await db.BeginTransactionAsync();
        try
        {
            var linked = await db.ExecuteScalarAsync<long>(
                "SELECT COUNT(*) FROM CanteenMenuItems WHERE CategoryId=@id AND CampusId=@campusId",
                new { id, campusId }, tx);
            if (linked > 0) { await tx.RollbackAsync(); return false; }
            var deleted = await db.ExecuteAsync(
                "DELETE FROM CanteenCategories WHERE CategoryId=@id AND CampusId=@campusId",
                new { id, campusId }, tx);
            await tx.CommitAsync();
            return deleted == 1;
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
    }

    public async Task<(int linkedItemCount, int historicalOrderCount)> GetDependencyCountsAsync(int categoryId)
    {
        await using var db = _tenants.CreateConnection();
        var row = await db.QuerySingleAsync<(int linkedItemCount, int historicalOrderCount)>(
            @"SELECT (SELECT COUNT(*) FROM CanteenMenuItems m
                        WHERE m.CategoryId=@categoryId) AS linkedItemCount,
                     (SELECT COUNT(*) FROM CanteenOrderItems oi
                        JOIN CanteenMenuItems m ON m.MenuItemId=oi.MenuItemId
                        WHERE m.CategoryId=@categoryId) AS historicalOrderCount",
            new { categoryId });
        return row;
    }

    public async Task<Dictionary<int, (int linkedItemCount, int historicalOrderCount)>> GetBatchDependencyCountsAsync(int campusId)
    {
        await using var db = _tenants.CreateConnection();
        var rows = await db.QueryAsync<(int CategoryId, int LinkedItemCount, int HistoricalOrderCount)>(
            @"SELECT c.CategoryId,
                (SELECT COUNT(*) FROM CanteenMenuItems m WHERE m.CategoryId=c.CategoryId) LinkedItemCount,
                (SELECT COUNT(*) FROM CanteenOrderItems oi
                   JOIN CanteenMenuItems m ON m.MenuItemId=oi.MenuItemId
                  WHERE m.CategoryId=c.CategoryId) HistoricalOrderCount
               FROM CanteenCategories c WHERE c.CampusId=@campusId",
            new { campusId });
        return rows.ToDictionary(x => x.CategoryId, x => (x.LinkedItemCount, x.HistoricalOrderCount));
    }
}
