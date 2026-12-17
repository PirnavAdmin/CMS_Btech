using BTech.DTOs.Fees;
using BTech.Services.Fees;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/fee-finance/expense-requests")]
public sealed class ExpenseRequestsController(ExpenseRequestService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] ExpenseRequestQuery query) =>
        Ok(new { success = true, data = await service.ListAsync(query) });

    [HttpGet("{requestId:long}")]
    public async Task<IActionResult> Get(long requestId) =>
        Ok(new { success = true, data = await service.GetAsync(requestId) });

    [HttpGet("{requestId:long}/history")]
    public async Task<IActionResult> History(long requestId)
    {
        var data = await service.GetAsync(requestId);
        return Ok(new { success = true, data = data.History });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] ExpenseRequestCreateRequest request)
    {
        var data = await service.CreateAsync(request);
        return CreatedAtAction(nameof(Get), new { requestId = data.ExpenseRequestId }, new { success = true, data });
    }
}
