using BTech.Data;
using BTech.InventoryManagement;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class InventoryRepository(
    ApplicationDbContext db,
    ILogger<InventoryRepository> logger) : IInventoryRepository
{
    public Task<InventoryPage<InventoryItemDto>> ListItemsAsync(InventoryScope scope, InventoryItemQuery query, CancellationToken ct)
        => WithConnection(scope, session => session.ListItems(query), ct);

    public Task<InventoryItemDetailsDto> GetItemAsync(InventoryScope scope, long id, CancellationToken ct)
        => WithConnection(scope, session => session.GetItemDetails(id), ct);

    public Task<InventoryItemDto> CreateItemAsync(InventoryScope scope, InventoryItemRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.CreateItem(request), ct);

    public Task<InventoryItemDto> UpdateItemAsync(InventoryScope scope, long id, InventoryItemRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.UpdateItem(id, request), ct);

    public Task<InventoryItemDto> SetItemStatusAsync(InventoryScope scope, long id, InventoryStatusRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.SetItemStatus(id, request), ct);

    public Task<IReadOnlyList<InventoryCategoryDto>> ListCategoriesAsync(InventoryScope scope, CancellationToken ct)
        => WithConnection(scope, session => session.ListCategories(), ct);

    public Task<InventoryCategoryDto> CreateCategoryAsync(InventoryScope scope, InventoryCatalogRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.CreateCategory(request), ct);

    public Task<IReadOnlyList<InventoryLocationDto>> ListLocationsAsync(InventoryScope scope, CancellationToken ct)
        => WithConnection(scope, session => session.ListLocations(), ct);

    public Task<InventoryLocationDto> CreateLocationAsync(InventoryScope scope, InventoryCatalogRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.CreateLocation(request), ct);

    public Task<InventoryPage<InventoryMovementDto>> ListMovementsAsync(InventoryScope scope, InventoryMovementQuery query, CancellationToken ct)
        => WithConnection(scope, session => session.ListMovements(query), ct);

    public Task<InventoryMovementReceiptDto> RecordMovementAsync(InventoryScope scope, InventoryMovementRequest request, CancellationToken ct)
        => WithConnection(scope, session => session.RecordMovement(request), ct);

    public Task<InventoryDashboardDto> GetDashboardAsync(InventoryScope scope, CancellationToken ct)
        => WithConnection(scope, session => session.DashboardSummary(), ct);

    public Task<InventoryIssuedSuppliesDto> ListIssuedSuppliesAsync(InventoryScope scope, string? location, string? search, CancellationToken ct)
        => WithConnection(scope, session => session.ListIssuedSupplies(location, search), ct);

    private async Task<T> WithConnection<T>(InventoryScope scope, Func<InventoryRepositorySession, Task<T>> action, CancellationToken ct)
    {
        try
        {
            await db.Database.OpenConnectionAsync(ct);
            try
            {
                var session = new InventoryRepositorySession(
                    db.Database.GetDbConnection(), scope.CollegeId, scope.CampusId, scope.ActorId, ct);
                return await action(session);
            }
            finally
            {
                await db.Database.CloseConnectionAsync();
            }
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new ContractException(409, "INVENTORY_DUPLICATE", "The code or request ID is already in use.");
        }
        catch (MySqlException ex) when (ex.Number == 1264)
        {
            throw new ContractException(409, "INVENTORY_QUANTITY_LIMIT", "The resulting stock exceeds the supported quantity range.");
        }
        catch (MySqlException ex) when (ex.Number is 1205 or 1213)
        {
            throw new ContractException(409, "INVENTORY_RETRY", "Inventory is being updated. Retry the operation using the same request ID for a stock movement.");
        }
        catch (MySqlException ex) when (ex.Number is 1054 or 1146)
        {
            logger.LogError(ex, "Inventory schema is unavailable. College {CollegeId}, campus {CampusId}",
                scope.CollegeId, scope.CampusId);
            throw new ContractException(503, "INVENTORY_SCHEMA_REQUIRED", "Inventory storage has not been provisioned for this college.");
        }
    }
}
