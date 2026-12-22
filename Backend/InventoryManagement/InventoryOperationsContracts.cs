namespace BTech.InventoryManagement;

public sealed record InventoryVendorRequest(string? Code, string? Name, string? ContactName, string? Phone, string? Email, string? Gstin);

public sealed record InventoryAssetRequest(
    long ItemId, long LocationId, string? AssetTag, string? SerialNumber, DateOnly? WarrantyUntil, string? Condition);

public sealed record InventoryAssignmentRequest(
    long AssetId, string? AssignedTo, string? ResponsiblePerson, string? Notes,
    long? EmployeeProfileId = null, long? DepartmentId = null, long? LocationId = null);
public sealed record InventoryAssetReturnRequest(string? Condition, string? Notes);
public sealed record InventoryMaintenanceRequest(long AssetId, string? Title, string? Description, string? Priority);
public sealed record InventoryMaintenanceUpdate(string? Status, string? ServiceProvider, string? Condition, decimal? FinalCost, string? Resolution);

public sealed record InventoryPurchaseLine(long ItemId, decimal Quantity, decimal UnitPrice);
public sealed record InventoryPurchaseRequest(string? RequestNumber, string? Purpose, string? Department, List<InventoryPurchaseLine>? Lines);
public sealed record InventoryPurchaseDecision(string? Status, string? Notes);
public sealed record InventoryPurchaseOrderRequest(long PurchaseRequestId, long VendorId, string? OrderNumber, DateOnly? ExpectedDate, decimal GstRate);
public sealed record InventoryReceiptLine(long ItemId, decimal AcceptedQty, decimal DamagedQty);
public sealed record InventoryReceiptRequest(
    Guid RequestId, long PurchaseOrderId, long LocationId, string? ReferenceNumber, List<InventoryReceiptLine>? Lines);

public sealed class InventoryOperationsQuery
{
    public string? Search { get; set; }
    public string? Status { get; set; }
    public long? PurchaseOrderId { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}
