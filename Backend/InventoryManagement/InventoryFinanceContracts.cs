namespace BTech.InventoryManagement;

public sealed record InventoryFinanceQuery(int Page = 1, int PageSize = 25, string? Status = null,
    long? VendorId = null, long? PurchaseOrderId = null, long? InvoiceId = null,
    DateOnly? From = null, DateOnly? To = null, string? Search = null);
public sealed record SupplierInvoiceInput(long PurchaseOrderId, long[] GoodsReceiptIds,
    string InvoiceNumber, DateOnly InvoiceDate, decimal Total);
public sealed record SupplierPaymentInput(long InvoiceId, decimal Amount, DateOnly PaymentDate,
    string Method, string? Reference);
public sealed record InventoryFinanceDecision(string Decision, string? Notes);
