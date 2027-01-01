using BTech.DTOs.Hostel;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.Hostel;

[ApiController]
[Authorize]
[Route("api/v1/hostel")]
public sealed class HostelOperationsController(IHostelService service) : ControllerBase
{
    [HttpGet("attendance")]
    public async Task<IActionResult> GetAttendance(
        [FromQuery] DateTime? date,
        [FromQuery] long? blockId,
        [FromQuery] string? search,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.GetAttendanceSheetAsync(HttpContext, date, blockId, search, ct) });

    [HttpPut("attendance/mark")]
    public async Task<IActionResult> MarkAttendance([FromBody] MarkHostelAttendanceRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.MarkAttendanceAsync(HttpContext, req, ct) });

    [HttpPost("attendance/bulk")]
    public async Task<IActionResult> BulkMarkAttendance([FromBody] BulkHostelAttendanceRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.BulkMarkAttendanceAsync(HttpContext, req, ct) });

    [HttpPost("attendance/mark-all-present")]
    public async Task<IActionResult> MarkAllPresent([FromBody] MarkAllPresentRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.MarkAllPresentAsync(HttpContext, req, ct) });

    [HttpGet("outpasses")]
    public async Task<IActionResult> ListOutpasses(
        [FromQuery] long? campusId,
        [FromQuery] string? status,
        [FromQuery] string? type,
        [FromQuery] long? blockId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListOutpassesAsync(HttpContext, campusId, status, type, blockId, search, page, pageSize, ct) });

    [HttpPost("outpasses")]
    public async Task<IActionResult> CreateOutpass([FromBody] CreateHostelOutpassRequest req, CancellationToken ct)
    {
        var created = await service.CreateOutpassAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPost("outpasses/{outpassId:long:min(1)}/approve-out")]
    public async Task<IActionResult> ApproveAndOutOutpass(long outpassId, [FromBody] ApproveOutpassRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.ApproveAndOutOutpassAsync(HttpContext, outpassId, req ?? new ApproveOutpassRequest(), ct) });

    [HttpPost("outpasses/{outpassId:long:min(1)}/reject")]
    public async Task<IActionResult> RejectOutpass(long outpassId, [FromBody] OutpassDecisionRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.RejectOutpassAsync(HttpContext, outpassId, req ?? new OutpassDecisionRequest(), ct) });

    [HttpPost("outpasses/{outpassId:long:min(1)}/return")]
    public async Task<IActionResult> ReturnOutpass(long outpassId, [FromBody] ReturnOutpassRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.ReturnOutpassAsync(HttpContext, outpassId, req ?? new ReturnOutpassRequest(), ct) });

    [HttpPatch("outpasses/{outpassId:long:min(1)}/status")]
    public async Task<IActionResult> UpdateOutpassStatus(long outpassId, [FromBody] UpdateHostelStatusRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateOutpassStatusAsync(HttpContext, outpassId, req.Status, null, ct) });

    [HttpGet("visitors")]
    public async Task<IActionResult> ListVisitors(
        [FromQuery] long? campusId,
        [FromQuery] string? status,
        [FromQuery] long? blockId,
        [FromQuery] DateTime? visitDate,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListVisitorsAsync(HttpContext, campusId, status, blockId, visitDate, search, page, pageSize, ct) });

    [HttpPost("visitors")]
    public async Task<IActionResult> CreateVisitor([FromBody] CreateHostelVisitorRequest req, CancellationToken ct)
    {
        var created = await service.CreateVisitorAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPost("visitors/{visitorId:long:min(1)}/checkout")]
    public async Task<IActionResult> CheckOutVisitor(long visitorId, [FromBody] VisitorCheckoutRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.CheckOutVisitorAsync(HttpContext, visitorId, req ?? new VisitorCheckoutRequest(), ct) });
}
