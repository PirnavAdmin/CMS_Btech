using BTech.InventoryManagement;

namespace BTech.Repositories.Interfaces;

public partial interface IInventoryOperationsRepository
{
    Task<object> Invoices(InventoryScope scope, InventoryFinanceQuery query, CancellationToken ct);
    Task<object> Invoice(InventoryScope scope, long id, CancellationToken ct);
    Task<object> SubmitInvoice(InventoryScope scope, SupplierInvoiceInput body, CancellationToken ct);
    Task<object> DecideInvoice(InventoryScope scope, long id, InventoryFinanceDecision body, CancellationToken ct);
    Task<object> PaymentRequests(InventoryScope scope, InventoryFinanceQuery query, CancellationToken ct);
    Task<object> PaymentRequest(InventoryScope scope, long id, CancellationToken ct);
    Task<object> SubmitPayment(InventoryScope scope, SupplierPaymentInput body, CancellationToken ct);
    Task<object> DecidePayment(InventoryScope scope, long id, InventoryFinanceDecision body, CancellationToken ct);
    Task<object> Payments(InventoryScope scope, InventoryFinanceQuery query, CancellationToken ct);
}
