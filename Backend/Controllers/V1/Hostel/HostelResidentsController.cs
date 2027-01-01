using BTech.DTOs.Hostel;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.Hostel;

[ApiController]
[Authorize]
[Route("api/v1/hostel")]
public sealed class HostelResidentsController(IHostelService service) : ControllerBase
{
    [HttpGet("residents")]
    public async Task<IActionResult> ListResidents(
        [FromQuery] long? campusId,
        [FromQuery] long? blockId,
        [FromQuery] string? branch,
        [FromQuery] string? status,
        [FromQuery] string? feeStatus,
        [FromQuery] string? messPlan,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListResidentsAsync(HttpContext, campusId, blockId, branch, status, feeStatus, messPlan, search, page, pageSize, ct) });

    [HttpGet("residents/{residentId:long:min(1)}")]
    public async Task<IActionResult> GetResident(long residentId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetResidentAsync(HttpContext, residentId, ct) });

    [HttpPost("residents")]
    public async Task<IActionResult> CreateResident([FromBody] CreateHostelResidentRequest req, CancellationToken ct)
    {
        var created = await service.CreateResidentAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("residents/{residentId:long:min(1)}")]
    public async Task<IActionResult> UpdateResident(long residentId, [FromBody] UpdateHostelResidentRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateResidentAsync(HttpContext, residentId, req, ct) });

    [HttpPost("residents/{residentId:long:min(1)}/checkout")]
    public async Task<IActionResult> CheckOutResident(long residentId, CancellationToken ct)
        => Ok(new { success = true, data = await service.CheckOutResidentAsync(HttpContext, residentId, ct) });

    [HttpGet("allocations")]
    public async Task<IActionResult> ListAllocations(
        [FromQuery] long? campusId,
        [FromQuery] string? status,
        [FromQuery] string? requestType,
        [FromQuery] long? preferredBlockId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListAllocationsAsync(HttpContext, campusId, status, requestType, preferredBlockId, search, page, pageSize, ct) });

    [HttpGet("allocations/{allocationId:long:min(1)}")]
    public async Task<IActionResult> GetAllocation(long allocationId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetAllocationAsync(HttpContext, allocationId, ct) });

    [HttpPost("allocations")]
    public async Task<IActionResult> CreateAllocation([FromBody] CreateHostelAllocationRequest req, CancellationToken ct)
    {
        var created = await service.CreateAllocationAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPost("allocations/{allocationId:long:min(1)}/approve")]
    public async Task<IActionResult> ApproveAllocation(long allocationId, [FromBody] ApproveHostelAllocationRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.ApproveAllocationAsync(HttpContext, allocationId, req, ct) });

    [HttpPost("allocations/{allocationId:long:min(1)}/reject")]
    public async Task<IActionResult> RejectAllocation(long allocationId, [FromBody] RejectHostelAllocationRequest? req, CancellationToken ct)
        => Ok(new { success = true, data = await service.RejectAllocationAsync(HttpContext, allocationId, req ?? new RejectHostelAllocationRequest(), ct) });
}
