using BTech.InventoryManagement;

namespace BTech.Repositories.Interfaces;

public partial interface IInventoryOperationsRepository
{
    Task<object> MyAssets(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> MyAsset(InventoryScope scope, long id, CancellationToken ct);
    Task<object> AssetHistory(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> Acknowledge(InventoryScope scope, long id, CancellationToken ct);
    Task<object> RequestReturn(InventoryScope scope, long id, AssetIssue request, CancellationToken ct);
    Task<object> RequestRepair(InventoryScope scope, long id, AssetIssue request, CancellationToken ct);
    Task<object> MyRequests(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> MyPurchaseRequests(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> GetMyPurchaseRequest(InventoryScope scope, long id, CancellationToken ct);
    Task<object> ReturnRequests(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> ApproveReturn(InventoryScope scope, long id, CancellationToken ct);
    Task<object> RejectReturn(InventoryScope scope, long id, CancellationToken ct);
}
