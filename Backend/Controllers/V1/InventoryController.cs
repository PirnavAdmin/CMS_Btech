using BTech.CampusManagement;
using BTech.InventoryManagement;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, CampusScoped, Route("api/v1/inventory")]
public sealed class InventoryController(InventoryService service) : ControllerBase
{
    [HttpGet("items")]
    public Task<ActionResult<InventoryResponse<InventoryPage<InventoryItemDto>>>> Items([FromQuery] InventoryItemQuery query, CancellationToken ct)
        => Run(() => service.ListItemsAsync(HttpContext, query, ct));

    [HttpGet("items/{id:long:min(1)}")]
    public Task<ActionResult<InventoryResponse<InventoryItemDetailsDto>>> Item(long id, CancellationToken ct)
        => Run(() => service.GetItemAsync(HttpContext, id, ct));

    [HttpPost("items")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public Task<ActionResult<InventoryResponse<InventoryItemDto>>> CreateItem([FromBody] InventoryItemRequest request, CancellationToken ct)
        => Run(() => service.CreateItemAsync(HttpContext, request, ct), 201);

    [HttpPut("items/{id:long:min(1)}")]
    public Task<ActionResult<InventoryResponse<InventoryItemDto>>> UpdateItem(long id, [FromBody] InventoryItemRequest request, CancellationToken ct)
        => Run(() => service.UpdateItemAsync(HttpContext, id, request, ct));

    [HttpPatch("items/{id:long:min(1)}/status")]
    public Task<ActionResult<InventoryResponse<InventoryItemDto>>> SetItemStatus(long id, [FromBody] InventoryStatusRequest request, CancellationToken ct)
        => Run(() => service.SetItemStatusAsync(HttpContext, id, request, ct));

    [HttpGet("categories")]
    public Task<ActionResult<InventoryResponse<IReadOnlyList<InventoryCategoryDto>>>> Categories(CancellationToken ct)
        => Run(() => service.ListCategoriesAsync(HttpContext, ct));

    [HttpPost("categories")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public Task<ActionResult<InventoryResponse<InventoryCategoryDto>>> CreateCategory([FromBody] InventoryCatalogRequest request, CancellationToken ct)
        => Run(() => service.CreateCategoryAsync(HttpContext, request, ct), 201);

    [HttpGet("locations")]
    public Task<ActionResult<InventoryResponse<IReadOnlyList<InventoryLocationDto>>>> Locations(CancellationToken ct)
        => Run(() => service.ListLocationsAsync(HttpContext, ct));

    [HttpPost("locations")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public Task<ActionResult<InventoryResponse<InventoryLocationDto>>> CreateLocation([FromBody] InventoryCatalogRequest request, CancellationToken ct)
        => Run(() => service.CreateLocationAsync(HttpContext, request, ct), 201);

    [HttpGet("movements")]
    public Task<ActionResult<InventoryResponse<InventoryPage<InventoryMovementDto>>>> Movements([FromQuery] InventoryMovementQuery query, CancellationToken ct)
        => Run(() => service.ListMovementsAsync(HttpContext, query, ct));

    [HttpPost("movements")]
    public Task<ActionResult<InventoryResponse<InventoryMovementReceiptDto>>> RecordMovement([FromBody] InventoryMovementRequest request, CancellationToken ct)
        => Run(() => service.RecordMovementAsync(HttpContext, request, ct));

    [HttpGet("dashboard-summary")]
    public Task<ActionResult<InventoryResponse<InventoryDashboardDto>>> DashboardSummary(CancellationToken ct)
        => Run(() => service.GetDashboardAsync(HttpContext, ct));

    private async Task<ActionResult<InventoryResponse<T>>> Run<T>(Func<Task<T>> action, int successStatus = 200)
    {
        try
        {
            var data = await action();
            return StatusCode(successStatus, new InventoryResponse<T>(true, data));
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
    }
}
