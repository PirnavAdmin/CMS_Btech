using BTech.InventoryManagement;

namespace BTech.Repositories.Interfaces;

public partial interface IInventoryOperationsRepository
{
    Task<object> Vendors(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> SaveVendor(InventoryScope scope, long? id, InventoryVendorRequest request, CancellationToken ct);
    Task<object> SetVendorStatus(InventoryScope scope, long id, InventoryStatusRequest request, CancellationToken ct);
    Task<object> Assets(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> GetAsset(InventoryScope scope, long id, CancellationToken ct);
    Task<object> SaveAsset(InventoryScope scope, long? id, InventoryAssetRequest request, CancellationToken ct);
    Task<object> Assignments(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> EmployeeDirectory(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> AssignAsset(InventoryScope scope, InventoryAssignmentRequest request, CancellationToken ct);
    Task<object> ReturnAsset(InventoryScope scope, long id, InventoryAssetReturnRequest request, CancellationToken ct);
    Task<object> Maintenance(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> CreateMaintenance(InventoryScope scope, InventoryMaintenanceRequest request, CancellationToken ct);
    Task<object> UpdateMaintenance(InventoryScope scope, long id, InventoryMaintenanceUpdate request, CancellationToken ct);
    Task<object> PurchaseRequests(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> GetPurchaseRequest(InventoryScope scope, long id, CancellationToken ct);
    Task<object> CreatePurchaseRequest(InventoryScope scope, InventoryPurchaseRequest request, CancellationToken ct);
    Task<object> DecidePurchaseRequest(InventoryScope scope, long id, InventoryPurchaseDecision request, CancellationToken ct);
    Task<object> PurchaseOrders(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> GetPurchaseOrder(InventoryScope scope, long id, CancellationToken ct);
    Task<object> CreatePurchaseOrder(InventoryScope scope, InventoryPurchaseOrderRequest request, CancellationToken ct);
    Task<object> Receipts(InventoryScope scope, InventoryOperationsQuery query, CancellationToken ct);
    Task<object> GetReceipt(InventoryScope scope, long id, CancellationToken ct);
    Task<object> CreateReceipt(InventoryScope scope, InventoryReceiptRequest request, CancellationToken ct);
}
