using BTech.CampusManagement;
using BTech.InventoryManagement;
using BTech.Middleware;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, CampusScoped, Route("api/v1/inventory")]
public sealed class InventoryFinanceController(InventoryService inventory, IInventoryOperationsRepository repository) : ControllerBase
{
    private InventoryScope Scope(string action)
    {
        var scope = inventory.ResolveWorkspace(HttpContext);
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT") &&
            StaffWorkspace.Authorized(HttpContext, "fees", action, scope.CollegeId))
            return scope;
        return inventory.ResolveScope(HttpContext);
    }

    [HttpGet("supplier-invoices")]
    public Task<IActionResult> Invoices([FromQuery] InventoryFinanceQuery query, CancellationToken ct)
        => Run(() => repository.Invoices(Scope("view"), query, ct));

    [HttpGet("supplier-invoices/{id:long:min(1)}")]
    public Task<IActionResult> Invoice(long id, CancellationToken ct)
        => Run(() => repository.Invoice(Scope("view"), id, ct));

    [HttpPost("supplier-invoices")]
    public Task<IActionResult> SubmitInvoice(SupplierInvoiceInput body, CancellationToken ct)
        => Run(() => repository.SubmitInvoice(Scope("create"), body, ct), 201);

    [HttpPatch("supplier-invoices/{id:long:min(1)}/decision")]
    public Task<IActionResult> DecideInvoice(long id, InventoryFinanceDecision body, CancellationToken ct)
        => Run(() => repository.DecideInvoice(inventory.ResolveScope(HttpContext), id, body, ct));

    [HttpGet("payment-requests")]
    public Task<IActionResult> PaymentRequests([FromQuery] InventoryFinanceQuery query, CancellationToken ct)
        => Run(() => repository.PaymentRequests(Scope("view"), query, ct));

    [HttpGet("payment-requests/{id:long:min(1)}")]
    public Task<IActionResult> PaymentRequest(long id, CancellationToken ct)
        => Run(() => repository.PaymentRequest(Scope("view"), id, ct));

    [HttpPost("payment-requests")]
    public Task<IActionResult> SubmitPayment(SupplierPaymentInput body, CancellationToken ct)
        => Run(() => repository.SubmitPayment(Scope("create"), body, ct), 201);

    [HttpPatch("payment-requests/{id:long:min(1)}/decision")]
    public Task<IActionResult> DecidePayment(long id, InventoryFinanceDecision body, CancellationToken ct)
        => Run(() => repository.DecidePayment(inventory.ResolveScope(HttpContext), id, body, ct));

    [HttpGet("payments")]
    public Task<IActionResult> Payments([FromQuery] InventoryFinanceQuery query, CancellationToken ct)
        => Run(() => repository.Payments(Scope("view"), query, ct));

    private async Task<IActionResult> Run(Func<Task<object>> operation, int status = 200)
    {
        try { return StatusCode(status, new { success = true, data = await operation() }); }
        catch (ContractException error)
        {
            return StatusCode(error.StatusCode, new { success = false, code = error.Code, message = error.Message });
        }
    }
}
