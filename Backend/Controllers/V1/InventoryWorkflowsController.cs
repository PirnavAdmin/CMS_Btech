using BTech.CampusManagement;
using BTech.InventoryManagement;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, CampusScoped, Route("api/v1/inventory")]
public sealed class InventoryWorkflowsController(InventoryService inventory, IInventoryOperationsRepository repository) : ControllerBase
{

    [HttpGet("my-assets")]
    public Task<IActionResult> MyAssets([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(scope => repository.MyAssets(scope, query, ct), employee: true);

    [HttpGet("my-assets/{id:long:min(1)}")]
    public Task<IActionResult> MyAsset(long id, CancellationToken ct)
        => Run(scope => repository.MyAsset(scope, id, ct), employee: true);

    [HttpGet("my-assets/history")]
    public Task<IActionResult> AssetHistory([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(scope => repository.AssetHistory(scope, query, ct), employee: true);

    [HttpPatch("my-assets/{id:long:min(1)}/acknowledge")]
    public Task<IActionResult> Acknowledge(long id, CancellationToken ct)
        => Run(scope => repository.Acknowledge(scope, id, ct), employee: true);

    [HttpPost("my-assets/{id:long:min(1)}/return-request")]
    public Task<IActionResult> RequestReturn(long id, AssetIssue request, CancellationToken ct)
        => Run(scope => repository.RequestReturn(scope, id, request, ct), employee: true, status: 201);

    [HttpPost("my-assets/{id:long:min(1)}/maintenance-request")]
    public Task<IActionResult> RequestRepair(long id, AssetIssue request, CancellationToken ct)
        => Run(scope => repository.RequestRepair(scope, id, request, ct), employee: true, status: 201);

    [HttpGet("my-requests")]
    public Task<IActionResult> MyRequests([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(scope => repository.MyRequests(scope, query, ct), employee: true);

    [HttpGet("requestable-items")]
    public async Task<IActionResult> RequestableItems([FromQuery] InventoryItemQuery query, CancellationToken ct)
    {
        try
        {
            return Ok(new { success = true, data = await inventory.ListRequestableItemsAsync(HttpContext, query, ct) });
        }
        catch (ContractException error)
        {
            return StatusCode(error.StatusCode, new { success = false, code = error.Code, message = error.Message });
        }
    }

    [HttpGet("issued-supplies")]
    public async Task<IActionResult> IssuedSupplies([FromQuery] string? location, [FromQuery] string? search, CancellationToken ct)
    {
        try
        {
            return Ok(new { success = true, data = await inventory.ListIssuedSuppliesAsync(HttpContext, location, search, ct) });
        }
        catch (ContractException error)
        {
            return StatusCode(error.StatusCode, new { success = false, code = error.Code, message = error.Message });
        }
    }

    [HttpGet("my-purchase-requests")]
    public Task<IActionResult> MyPurchaseRequests([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(scope => repository.MyPurchaseRequests(scope, query, ct), employee: true);

    [HttpGet("my-purchase-requests/{id:long:min(1)}")]
    public Task<IActionResult> GetMyPurchaseRequest(long id, CancellationToken ct)
        => Run(scope => repository.GetMyPurchaseRequest(scope, id, ct), employee: true);

    [HttpPost("my-purchase-requests")]
    public Task<IActionResult> CreateMyPurchaseRequest([FromBody] InventoryPurchaseRequest request, CancellationToken ct)
        => Run(scope => repository.CreatePurchaseRequest(scope, request, ct), employee: true, status: 201);

    [HttpGet("return-requests")]
    public Task<IActionResult> ReturnRequests([FromQuery] InventoryOperationsQuery query, CancellationToken ct)
        => Run(scope => repository.ReturnRequests(scope, query, ct));

    [HttpPatch("return-requests/{id:long:min(1)}/approve")]
    public Task<IActionResult> ApproveReturn(long id, CancellationToken ct)
        => Run(scope => repository.ApproveReturn(scope, id, ct));

    [HttpPatch("return-requests/{id:long:min(1)}/reject")]
    public Task<IActionResult> RejectReturn(long id, CancellationToken ct)
        => Run(scope => repository.RejectReturn(scope, id, ct));

    private async Task<IActionResult> Run(Func<InventoryScope, Task<object>> action, bool employee = false, int status = 200)
    {
        try
        {
            var scope = employee ? inventory.ResolveWorkspace(HttpContext) : inventory.ResolveScope(HttpContext);
            return StatusCode(status, new { success = true, data = await action(scope) });
        }
        catch (ContractException error)
        {
            return StatusCode(error.StatusCode, new { success = false, code = error.Code, message = error.Message });
        }
    }
}
