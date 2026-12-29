using BTech.InventoryManagement;

namespace BTech.Repositories.Interfaces;

public interface IInventoryRepository
{
    Task<InventoryPage<InventoryItemDto>> ListItemsAsync(InventoryScope scope, InventoryItemQuery query, CancellationToken ct);
    Task<InventoryItemDetailsDto> GetItemAsync(InventoryScope scope, long id, CancellationToken ct);
    Task<InventoryItemDto> CreateItemAsync(InventoryScope scope, InventoryItemRequest request, CancellationToken ct);
    Task<InventoryItemDto> UpdateItemAsync(InventoryScope scope, long id, InventoryItemRequest request, CancellationToken ct);
    Task<InventoryItemDto> SetItemStatusAsync(InventoryScope scope, long id, InventoryStatusRequest request, CancellationToken ct);
    Task<IReadOnlyList<InventoryCategoryDto>> ListCategoriesAsync(InventoryScope scope, CancellationToken ct);
    Task<InventoryCategoryDto> CreateCategoryAsync(InventoryScope scope, InventoryCatalogRequest request, CancellationToken ct);
    Task<IReadOnlyList<InventoryLocationDto>> ListLocationsAsync(InventoryScope scope, CancellationToken ct);
    Task<InventoryLocationDto> CreateLocationAsync(InventoryScope scope, InventoryCatalogRequest request, CancellationToken ct);
    Task<InventoryPage<InventoryMovementDto>> ListMovementsAsync(InventoryScope scope, InventoryMovementQuery query, CancellationToken ct);
    Task<InventoryMovementReceiptDto> RecordMovementAsync(InventoryScope scope, InventoryMovementRequest request, CancellationToken ct);
    Task<InventoryDashboardDto> GetDashboardAsync(InventoryScope scope, CancellationToken ct);
    Task<InventoryIssuedSuppliesDto> ListIssuedSuppliesAsync(InventoryScope scope, string? location, string? search, CancellationToken ct);
}
