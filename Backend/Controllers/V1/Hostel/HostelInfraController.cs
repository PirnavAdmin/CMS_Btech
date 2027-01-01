using BTech.DTOs.Hostel;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.Hostel;

[ApiController]
[Authorize]
[Route("api/v1/hostel")]
public sealed class HostelInfraController(IHostelService service) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] long? campusId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetDashboardAsync(HttpContext, campusId, ct) });

    [HttpGet("students-lookup")]
    public async Task<IActionResult> StudentsLookup([FromQuery] string? search, [FromQuery] int limit = 50, CancellationToken ct = default)
        => Ok(new { success = true, data = await service.SearchCollegeStudentsAsync(HttpContext, search, limit, ct) });

    [HttpGet("blocks")]
    public async Task<IActionResult> ListBlocks(
        [FromQuery] long? campusId,
        [FromQuery] string? search,
        [FromQuery] string? type,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListBlocksAsync(HttpContext, campusId, search, type, status, page, pageSize, ct) });

    [HttpGet("blocks/{blockId:long:min(1)}")]
    public async Task<IActionResult> GetBlock(long blockId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetBlockAsync(HttpContext, blockId, ct) });

    [HttpPost("blocks")]
    public async Task<IActionResult> CreateBlock([FromBody] SaveHostelBlockRequest req, CancellationToken ct)
    {
        var created = await service.CreateBlockAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("blocks/{blockId:long:min(1)}")]
    public async Task<IActionResult> UpdateBlock(long blockId, [FromBody] SaveHostelBlockRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateBlockAsync(HttpContext, blockId, req, ct) });

    [HttpPatch("blocks/{blockId:long:min(1)}/status")]
    public async Task<IActionResult> UpdateBlockStatus(long blockId, [FromBody] UpdateHostelStatusRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateBlockStatusAsync(HttpContext, blockId, req.Status, ct) });

    [HttpDelete("blocks/{blockId:long:min(1)}")]
    public async Task<IActionResult> DeleteBlock(long blockId, CancellationToken ct)
    {
        await service.DeleteBlockAsync(HttpContext, blockId, ct);
        return Ok(new { success = true, message = "Hostel block deleted." });
    }

    [HttpGet("rooms")]
    public async Task<IActionResult> ListRooms(
        [FromQuery] long? campusId,
        [FromQuery] long? blockId,
        [FromQuery] string? availability,
        [FromQuery] string? status,
        [FromQuery] string? roomType,
        [FromQuery] string? acType,
        [FromQuery] int? floor,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListRoomsAsync(HttpContext, campusId, blockId, availability, status, roomType, acType, floor, search, page, pageSize, ct) });

    [HttpGet("rooms/{roomId:long:min(1)}")]
    public async Task<IActionResult> GetRoom(long roomId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetRoomAsync(HttpContext, roomId, ct) });

    [HttpPost("rooms")]
    public async Task<IActionResult> CreateRoom([FromBody] SaveHostelRoomRequest req, CancellationToken ct)
    {
        var created = await service.CreateRoomAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("rooms/{roomId:long:min(1)}")]
    public async Task<IActionResult> UpdateRoom(long roomId, [FromBody] SaveHostelRoomRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateRoomAsync(HttpContext, roomId, req, ct) });

    [HttpDelete("rooms/{roomId:long:min(1)}")]
    public async Task<IActionResult> DeleteRoom(long roomId, CancellationToken ct)
    {
        await service.DeleteRoomAsync(HttpContext, roomId, ct);
        return Ok(new { success = true, message = "Hostel room deleted." });
    }

    [HttpPatch("beds/{bedId:long:min(1)}/status")]
    public async Task<IActionResult> UpdateBedStatus(long bedId, [FromBody] UpdateHostelStatusRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateBedStatusAsync(HttpContext, bedId, req.Status, ct) });

    [HttpGet("beds/available")]
    public async Task<IActionResult> ListAvailableBeds(
        [FromQuery] long? campusId,
        [FromQuery] long? blockId,
        [FromQuery] string? roomType,
        [FromQuery] string? acType,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListAvailableBedsAsync(HttpContext, campusId, blockId, roomType, acType, ct) });
}
