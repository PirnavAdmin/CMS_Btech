using BTech.InventoryManagement;
using BTech.Middleware;
using BTech.Repositories.Interfaces;

namespace BTech.Services;

public sealed class InventoryOperationsService(InventoryService inventory, IInventoryOperationsRepository repository)
{
    private InventoryScope ResolveReadScope(HttpContext context)
    {
        var scope = inventory.ResolveWorkspace(context);
        if (!CollegeDataScope.HasRole(context, "STUDENT") &&
            StaffWorkspace.Authorized(context, "fees", "view", scope.CollegeId))
            return scope;
        return inventory.ResolveScope(context);
    }

    public Task<object> Vendors(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.Vendors(ResolveReadScope(context), query, ct);

    public Task<object> CreateVendor(HttpContext context, InventoryVendorRequest request, CancellationToken ct)
        => repository.SaveVendor(inventory.ResolveScope(context), null, request, ct);

    public Task<object> UpdateVendor(HttpContext context, long id, InventoryVendorRequest request, CancellationToken ct)
        => repository.SaveVendor(inventory.ResolveScope(context), id, request, ct);

    public Task<object> SetVendorStatus(HttpContext context, long id, InventoryStatusRequest request, CancellationToken ct)
        => repository.SetVendorStatus(inventory.ResolveScope(context), id, request, ct);

    public Task<object> Assets(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.Assets(inventory.ResolveScope(context), query, ct);

    public Task<object> GetAsset(HttpContext context, long id, CancellationToken ct)
        => repository.GetAsset(inventory.ResolveScope(context), id, ct);

    public Task<object> CreateAsset(HttpContext context, InventoryAssetRequest request, CancellationToken ct)
        => repository.SaveAsset(inventory.ResolveScope(context), null, request, ct);

    public Task<object> UpdateAsset(HttpContext context, long id, InventoryAssetRequest request, CancellationToken ct)
        => repository.SaveAsset(inventory.ResolveScope(context), id, request, ct);

    public Task<object> Assignments(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.Assignments(inventory.ResolveScope(context), query, ct);

    public Task<object> EmployeeDirectory(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.EmployeeDirectory(inventory.ResolveScope(context), query, ct);

    public Task<object> AssignAsset(HttpContext context, InventoryAssignmentRequest request, CancellationToken ct)
        => repository.AssignAsset(inventory.ResolveScope(context), request, ct);

    public Task<object> ReturnAsset(HttpContext context, long id, InventoryAssetReturnRequest request, CancellationToken ct)
        => repository.ReturnAsset(inventory.ResolveScope(context), id, request, ct);

    public Task<object> Maintenance(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.Maintenance(inventory.ResolveScope(context), query, ct);

    public Task<object> CreateMaintenance(HttpContext context, InventoryMaintenanceRequest request, CancellationToken ct)
        => repository.CreateMaintenance(inventory.ResolveScope(context), request, ct);

    public Task<object> UpdateMaintenance(HttpContext context, long id, InventoryMaintenanceUpdate request, CancellationToken ct)
        => repository.UpdateMaintenance(inventory.ResolveScope(context), id, request, ct);

    public Task<object> PurchaseRequests(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.PurchaseRequests(inventory.ResolveScope(context), query, ct);

    public Task<object> GetPurchaseRequest(HttpContext context, long id, CancellationToken ct)
        => repository.GetPurchaseRequest(inventory.ResolveScope(context), id, ct);

    public Task<object> CreatePurchaseRequest(HttpContext context, InventoryPurchaseRequest request, CancellationToken ct)
        => repository.CreatePurchaseRequest(inventory.ResolveScope(context), request, ct);

    public Task<object> DecidePurchaseRequest(HttpContext context, long id, InventoryPurchaseDecision request, CancellationToken ct)
        => repository.DecidePurchaseRequest(inventory.ResolveScope(context), id, request, ct);

    public Task<object> PurchaseOrders(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.PurchaseOrders(ResolveReadScope(context), query, ct);

    public Task<object> GetPurchaseOrder(HttpContext context, long id, CancellationToken ct)
        => repository.GetPurchaseOrder(ResolveReadScope(context), id, ct);

    public Task<object> CreatePurchaseOrder(HttpContext context, InventoryPurchaseOrderRequest request, CancellationToken ct)
        => repository.CreatePurchaseOrder(inventory.ResolveScope(context), request, ct);

    public Task<object> Receipts(HttpContext context, InventoryOperationsQuery query, CancellationToken ct)
        => repository.Receipts(ResolveReadScope(context), query, ct);

    public Task<object> GetReceipt(HttpContext context, long id, CancellationToken ct)
        => repository.GetReceipt(ResolveReadScope(context), id, ct);

    public Task<object> CreateReceipt(HttpContext context, InventoryReceiptRequest request, CancellationToken ct)
        => repository.CreateReceipt(inventory.ResolveScope(context), request, ct);
}
