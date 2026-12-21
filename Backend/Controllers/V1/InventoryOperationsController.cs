using BTech.CampusManagement;
using BTech.InventoryManagement;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, CampusScoped, Route("api/v1/inventory")]
public sealed class InventoryOperationsController(InventoryOperationsService service) : ControllerBase
{

    [HttpGet("vendors")]
    public Task<IActionResult> Vendors([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.Vendors(HttpContext, query, ct));

    [HttpPost("vendors")]
    public Task<IActionResult> CreateVendor([FromBody] InventoryVendorRequest request, CancellationToken ct)
        => Run(() => service.CreateVendor(HttpContext, request, ct), 201);

    [HttpPut("vendors/{id:long:min(1)}")]
    public Task<IActionResult> UpdateVendor(long id, [FromBody] InventoryVendorRequest request, CancellationToken ct)
        => Run(() => service.UpdateVendor(HttpContext, id, request, ct));

    [HttpPatch("vendors/{id:long:min(1)}/status")]
    public Task<IActionResult> SetVendorStatus(long id, [FromBody] InventoryStatusRequest request, CancellationToken ct)
        => Run(() => service.SetVendorStatus(HttpContext, id, request, ct));

    [HttpGet("assets")]
    public Task<IActionResult> Assets([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.Assets(HttpContext, query, ct));

    [HttpGet("assets/{id:long:min(1)}")]
    public Task<IActionResult> GetAsset(long id, CancellationToken ct)
        => Run(() => service.GetAsset(HttpContext, id, ct));

    [HttpPost("assets")]
    public Task<IActionResult> CreateAsset([FromBody] InventoryAssetRequest request, CancellationToken ct)
        => Run(() => service.CreateAsset(HttpContext, request, ct), 201);

    [HttpPut("assets/{id:long:min(1)}")]
    public Task<IActionResult> UpdateAsset(long id, [FromBody] InventoryAssetRequest request, CancellationToken ct)
        => Run(() => service.UpdateAsset(HttpContext, id, request, ct));

    [HttpGet("asset-assignments")]
    public Task<IActionResult> Assignments([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.Assignments(HttpContext, query, ct));

    [HttpGet("employee-directory")]
    public Task<IActionResult> EmployeeDirectory([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.EmployeeDirectory(HttpContext, query, ct));

    [HttpPost("asset-assignments")]
    public Task<IActionResult> AssignAsset([FromBody] InventoryAssignmentRequest request, CancellationToken ct)
        => Run(() => service.AssignAsset(HttpContext, request, ct), 201);

    [HttpPatch("asset-assignments/{id:long:min(1)}/return")]
    public Task<IActionResult> ReturnAsset(long id, [FromBody] InventoryAssetReturnRequest request, CancellationToken ct)
        => Run(() => service.ReturnAsset(HttpContext, id, request, ct));

    [HttpGet("maintenance-requests")]
    public Task<IActionResult> Maintenance([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.Maintenance(HttpContext, query, ct));

    [HttpPost("maintenance-requests")]
    public Task<IActionResult> CreateMaintenance([FromBody] InventoryMaintenanceRequest request, CancellationToken ct)
        => Run(() => service.CreateMaintenance(HttpContext, request, ct), 201);

    [HttpPatch("maintenance-requests/{id:long:min(1)}/status")]
    public Task<IActionResult> UpdateMaintenance(long id, [FromBody] InventoryMaintenanceUpdate request, CancellationToken ct)
        => Run(() => service.UpdateMaintenance(HttpContext, id, request, ct));

    [HttpGet("purchase-requests")]
    public Task<IActionResult> PurchaseRequests([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.PurchaseRequests(HttpContext, query, ct));

    [HttpGet("purchase-requests/{id:long:min(1)}")]
    public Task<IActionResult> GetPurchaseRequest(long id, CancellationToken ct)
        => Run(() => service.GetPurchaseRequest(HttpContext, id, ct));

    [HttpPost("purchase-requests")]
    public Task<IActionResult> CreatePurchaseRequest([FromBody] InventoryPurchaseRequest request, CancellationToken ct)
        => Run(() => service.CreatePurchaseRequest(HttpContext, request, ct), 201);

    [HttpPatch("purchase-requests/{id:long:min(1)}/decision")]
    public Task<IActionResult> DecidePurchaseRequest(long id, [FromBody] InventoryPurchaseDecision request, CancellationToken ct)
        => Run(() => service.DecidePurchaseRequest(HttpContext, id, request, ct));

    [HttpGet("purchase-orders")]
    public Task<IActionResult> PurchaseOrders([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.PurchaseOrders(HttpContext, query, ct));

    [HttpGet("purchase-orders/{id:long:min(1)}")]
    public Task<IActionResult> GetPurchaseOrder(long id, CancellationToken ct)
        => Run(() => service.GetPurchaseOrder(HttpContext, id, ct));

    [HttpPost("purchase-orders")]
    public Task<IActionResult> CreatePurchaseOrder([FromBody] InventoryPurchaseOrderRequest request, CancellationToken ct)
        => Run(() => service.CreatePurchaseOrder(HttpContext, request, ct), 201);

    [HttpGet("goods-receipts")]
    public Task<IActionResult> Receipts([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(() => service.Receipts(HttpContext, query, ct));

    [HttpGet("goods-receipts/{id:long:min(1)}")]
    public Task<IActionResult> GetReceipt(long id, CancellationToken ct)
        => Run(() => service.GetReceipt(HttpContext, id, ct));

    [HttpPost("goods-receipts")]
    public Task<IActionResult> CreateReceipt([FromBody] InventoryReceiptRequest request, CancellationToken ct)
        => Run(() => service.CreateReceipt(HttpContext, request, ct));

    private async Task<IActionResult> Run(Func<Task<object>> operation, int status = 200)
    {
        try
        {
            return StatusCode(status, new { success = true, data = await operation() });
        }
        catch (ContractException error)
        {
            return StatusCode(error.StatusCode, new { success = false, code = error.Code, message = error.Message });
        }
    }
}
