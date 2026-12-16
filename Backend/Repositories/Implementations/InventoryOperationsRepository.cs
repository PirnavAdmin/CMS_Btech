using System.Data;
using System.Data.Common;
using BTech.Data;
using BTech.InventoryManagement;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Dapper;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed partial class InventoryOperationsRepository(ApplicationDbContext context, ILogger<InventoryOperationsRepository> logger)
    : IInventoryOperationsRepository
{
    private DbConnection Database => context.Database.GetDbConnection();

    private async Task<object> Read(InventoryScope scope, CancellationToken ct, Func<Task<object>> action)
    {
        try
        {
            await context.Database.OpenConnectionAsync(ct);
            try { return await action(); }
            finally { await context.Database.CloseConnectionAsync(); }
        }
        catch (MySqlException error) when (error.Number is 1062 or 1205 or 1213 or 1264)
        {
            throw error.Number switch
            {
                1062 => Conflict("The code, receipt request ID, or active record is already in use."),
                1264 => Conflict("The resulting quantity or amount exceeds the supported range."),
                _ => new ContractException(409, "INVENTORY_OPERATION_RETRY", "Inventory is being updated. Retry the action."),
            };
        }
        catch (MySqlException error) when (error.Number is 1054 or 1146)
        {
            logger.LogError(error, "Inventory Operations schema is unavailable for college {CollegeId}.", scope.CollegeId);
            throw new ContractException(503, "INVENTORY_OPERATIONS_SCHEMA_REQUIRED", "Apply the Inventory Operations migration for this tenant.");
        }
    }

    private Task<object> Write(InventoryScope scope, CancellationToken ct, Func<DbTransaction, Task<object>> action)
        => Read(scope, ct, async () =>
        {
            await using var transaction = await Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
            var result = await action(transaction);
            await transaction.CommitAsync(ct);
            return result;
        });

    private static CommandDefinition Cmd(InventoryScope scope, CancellationToken ct, string sql, object? args = null, DbTransaction? tx = null)
    {
        var parameters = new DynamicParameters(args);
        parameters.Add("CollegeId", scope.CollegeId);
        parameters.Add("CampusId", scope.CampusId);
        parameters.Add("ActorId", scope.ActorId);
        return new CommandDefinition(sql, parameters, tx, cancellationToken: ct);
    }

    private Task<long> LastId(InventoryScope scope, CancellationToken ct, DbTransaction tx)
        => Database.ExecuteScalarAsync<long>(Cmd(scope, ct, "SELECT LAST_INSERT_ID()", tx: tx));

    private async Task<object> Page(InventoryScope scope, CancellationToken ct, InventoryOperationsQuery query, string sql)
    {
        if (query.Page < 1 || query.PageSize is < 1 or > 100) throw Invalid("Invalid page or pageSize.");
        if (query.PurchaseOrderId is <= 0) throw Invalid("purchaseOrderId must be positive.");
        var rows = (await Database.QueryAsync(Cmd(scope, ct, sql, new
        {
            Search = Text(query.Search, 150),
            Status = Text(query.Status, 25)?.ToUpperInvariant(),
            query.PurchaseOrderId,
            Limit = query.PageSize + 1,
            Offset = ((long)query.Page - 1) * query.PageSize,
        }))).ToArray();
        return new { items = rows.Take(query.PageSize).ToArray(), query.Page, query.PageSize, hasNext = rows.Length > query.PageSize };
    }

    private async Task<object> One(InventoryScope scope, CancellationToken ct, string sql, object args, string name, DbTransaction? tx = null)
    {
        object? result = await Database.QuerySingleOrDefaultAsync(Cmd(scope, ct, sql, args, tx));
        return result ?? throw Missing(name);
    }

    private static string? Text(string? value, int max, string name = "value")
    {
        var clean = value?.Trim();
        if (string.IsNullOrEmpty(clean)) return null;
        return clean.Length <= max ? clean : throw Invalid($"{name} exceeds {max} characters.");
    }

    private static string Required(string? value, int max, string name)
        => Text(value, max, name) ?? throw Invalid($"{name} is required.");

    private static string Token(string? value, string name, params string[] allowed)
    {
        var clean = Required(value, 24, name).ToUpperInvariant();
        return allowed.Contains(clean) ? clean : throw Invalid($"Choose a valid {name}.");
    }

    private static string Condition(string? value) => Token(value, "condition", "GOOD", "FAIR", "NEEDS_SERVICE", "DAMAGED");
    private static string AvailableStatus(string condition) => condition is "GOOD" or "FAIR" ? "AVAILABLE" : "MAINTENANCE";

    private static decimal Number(decimal value, int scale, bool allowZero, string name)
    {
        var max = scale == 3 ? 999999999999999.999m : 9999999999999999.99m;
        if (value < 0 || (!allowZero && value == 0) || value > max || decimal.Round(value, scale) != value)
            throw Invalid($"{name} is out of range or has too many decimal places.");
        return value;
    }

    private static ContractException Invalid(string message) => new(400, "INVENTORY_OPERATION_INVALID", message);
    private static ContractException Missing(string record) => new(404, "INVENTORY_OPERATION_NOT_FOUND", $"The inventory {record} was not found in this workspace.");
    private static ContractException Conflict(string message) => new(409, "INVENTORY_OPERATION_CONFLICT", message);
}
