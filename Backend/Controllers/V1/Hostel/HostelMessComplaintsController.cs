using BTech.DTOs.Hostel;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.Hostel;

[ApiController]
[Authorize]
[Route("api/v1/hostel")]
public sealed class HostelMessComplaintsController(IHostelService service) : ControllerBase
{
    [HttpGet("mess/summary")]
    public async Task<IActionResult> GetMessSummary(CancellationToken ct)
        => Ok(new { success = true, data = await service.GetMessSummaryAsync(HttpContext, ct) });

    [HttpGet("mess/menu")]
    public async Task<IActionResult> GetMessMenu(CancellationToken ct)
        => Ok(new { success = true, data = await service.GetMessMenuAsync(HttpContext, ct) });

    [HttpPut("mess/menu/{dayOfWeek}")]
    public async Task<IActionResult> UpdateMessMenuDay(string dayOfWeek, [FromBody] SaveMessMenuDayRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateMessMenuDayAsync(HttpContext, dayOfWeek, req, ct) });

    [HttpGet("mess/rebates")]
    public async Task<IActionResult> ListMessRebates(
        [FromQuery] string? status,
        [FromQuery] long? blockId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListMessRebatesAsync(HttpContext, status, blockId, search, page, pageSize, ct) });

    [HttpPost("mess/rebates")]
    public async Task<IActionResult> CreateMessRebate([FromBody] CreateMessRebateRequest req, CancellationToken ct)
    {
        var created = await service.CreateMessRebateAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPost("mess/rebates/{rebateId:long:min(1)}/approve")]
    public async Task<IActionResult> ApproveMessRebate(long rebateId, [FromBody] RebateDecisionRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.DecideMessRebateAsync(HttpContext, rebateId, "Approved", req ?? new RebateDecisionRequest(), ct) });

    [HttpPost("mess/rebates/{rebateId:long:min(1)}/reject")]
    public async Task<IActionResult> RejectMessRebate(long rebateId, [FromBody] RebateDecisionRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.DecideMessRebateAsync(HttpContext, rebateId, "Rejected", req ?? new RebateDecisionRequest(), ct) });

    [HttpGet("complaints")]
    public async Task<IActionResult> ListComplaints(
        [FromQuery] long? campusId,
        [FromQuery] string? status,
        [FromQuery] string? priority,
        [FromQuery] string? category,
        [FromQuery] long? blockId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListComplaintsAsync(HttpContext, campusId, status, priority, category, blockId, search, page, pageSize, ct) });

    [HttpGet("complaints/{complaintId:long:min(1)}")]
    public async Task<IActionResult> GetComplaint(long complaintId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetComplaintAsync(HttpContext, complaintId, ct) });

    [HttpPost("complaints")]
    public async Task<IActionResult> CreateComplaint([FromBody] SaveHostelComplaintRequest req, CancellationToken ct)
    {
        var created = await service.CreateComplaintAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("complaints/{complaintId:long:min(1)}")]
    public async Task<IActionResult> UpdateComplaint(long complaintId, [FromBody] SaveHostelComplaintRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateComplaintAsync(HttpContext, complaintId, req, ct) });

    [HttpPost("complaints/{complaintId:long:min(1)}/assign")]
    public async Task<IActionResult> AssignComplaint(long complaintId, [FromBody] AssignHostelComplaintRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.AssignComplaintAsync(HttpContext, complaintId, req, ct) });

    [HttpPost("complaints/{complaintId:long:min(1)}/resolve")]
    public async Task<IActionResult> ResolveComplaint(long complaintId, [FromBody] ResolveHostelComplaintRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.ResolveComplaintAsync(HttpContext, complaintId, req, ct) });

    [HttpDelete("complaints/{complaintId:long:min(1)}")]
    public async Task<IActionResult> DeleteComplaint(long complaintId, CancellationToken ct)
    {
        await service.DeleteComplaintAsync(HttpContext, complaintId, ct);
        return Ok(new { success = true, message = "Complaint deleted." });
    }
}
