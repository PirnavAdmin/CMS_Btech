using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/fee-refunds")]
public sealed class FeeRefundsController(IFeeRefundService service) : ControllerBase
{
    [HttpGet("payments/{paymentId:long}/request-limit")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Limit(long paymentId)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var result = await service.LimitAsync(paymentId, collegeId);
        return result is null
            ? NotFound(new { success = false, message = "Original payment not found." })
            : Ok(new { success = true, data = result });
    }

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] FeeRefundRequestQuery query)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        return Ok(new { success = true, data = await service.ListAsync(query, collegeId) });
    }

    [HttpGet("{refundRequestId:long}")]
    public async Task<IActionResult> Get(long refundRequestId)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var result = await service.GetAsync(refundRequestId, collegeId);
        return result is null
            ? NotFound(new { success = false, message = "Refund request not found." })
            : Ok(new { success = true, data = result });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] FeeRefundRequestCreateRequest request)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var result = await service.CreateAsync(request, CollegeDataScope.Actor(HttpContext), collegeId);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = result });
    }
}
