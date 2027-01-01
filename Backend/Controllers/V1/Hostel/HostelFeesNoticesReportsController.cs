using System.Text;
using BTech.DTOs.Hostel;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.Hostel;

[ApiController]
[Authorize]
[Route("api/v1/hostel")]
public sealed class HostelFeesNoticesReportsController(IHostelService service) : ControllerBase
{
    [HttpGet("fees")]
    public async Task<IActionResult> ListFees(
        [FromQuery] long? campusId,
        [FromQuery] string? status,
        [FromQuery] long? blockId,
        [FromQuery] string? semester,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListFeesAsync(HttpContext, campusId, status, blockId, semester, search, page, pageSize, ct) });

    [HttpGet("fees/{feeLedgerId:long:min(1)}")]
    public async Task<IActionResult> GetFeeLedger(long feeLedgerId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetFeeLedgerAsync(HttpContext, feeLedgerId, ct) });

    [HttpPost("fees")]
    public async Task<IActionResult> CreateFeeLedger([FromBody] SaveHostelFeeLedgerRequest req, CancellationToken ct)
    {
        var created = await service.CreateFeeLedgerAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("fees/{feeLedgerId:long:min(1)}")]
    public async Task<IActionResult> UpdateFeeLedger(long feeLedgerId, [FromBody] SaveHostelFeeLedgerRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateFeeLedgerAsync(HttpContext, feeLedgerId, req, ct) });

    [HttpPost("fees/{feeLedgerId:long:min(1)}/payments")]
    public async Task<IActionResult> RecordFeePayment(long feeLedgerId, [FromBody] RecordHostelFeePaymentRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.RecordFeePaymentAsync(HttpContext, feeLedgerId, req, ct) });

    [HttpGet("fees/{feeLedgerId:long:min(1)}/receipts")]
    public async Task<IActionResult> ListFeeReceipts(long feeLedgerId, CancellationToken ct)
        => Ok(new { success = true, data = await service.ListFeeReceiptsAsync(HttpContext, feeLedgerId, ct) });

    [HttpGet("notices")]
    public async Task<IActionResult> ListNotices(
        [FromQuery] long? campusId,
        [FromQuery] string? audience,
        [FromQuery] string? category,
        [FromQuery] bool? pinned,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
        => Ok(new { success = true, data = await service.ListNoticesAsync(HttpContext, campusId, audience, category, pinned, search, page, pageSize, ct) });

    [HttpPost("notices")]
    public async Task<IActionResult> CreateNotice([FromBody] SaveHostelNoticeRequest req, CancellationToken ct)
    {
        var created = await service.CreateNoticeAsync(HttpContext, req, ct);
        return StatusCode(StatusCodes.Status201Created, new { success = true, data = created });
    }

    [HttpPut("notices/{noticeId:long:min(1)}")]
    public async Task<IActionResult> UpdateNotice(long noticeId, [FromBody] SaveHostelNoticeRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.UpdateNoticeAsync(HttpContext, noticeId, req, ct) });

    [HttpPatch("notices/{noticeId:long:min(1)}/pin")]
    public async Task<IActionResult> SetNoticePin(long noticeId, [FromBody] TogglePinNoticeRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.SetNoticePinAsync(HttpContext, noticeId, req.Pinned, ct) });

    [HttpDelete("notices/{noticeId:long:min(1)}")]
    public async Task<IActionResult> DeleteNotice(long noticeId, CancellationToken ct)
    {
        await service.DeleteNoticeAsync(HttpContext, noticeId, ct);
        return Ok(new { success = true, message = "Notice deleted." });
    }

    [HttpGet("safety-info")]
    public async Task<IActionResult> GetSafetyInfo(CancellationToken ct)
        => Ok(new { success = true, data = await service.GetSafetyInfoAsync(HttpContext, ct) });

    [HttpPut("safety-info")]
    public async Task<IActionResult> SaveSafetyInfo([FromBody] SaveHostelSafetyInfoRequest req, CancellationToken ct)
        => Ok(new { success = true, data = await service.SaveSafetyInfoAsync(HttpContext, req, ct) });

    [HttpGet("reports/summary")]
    public async Task<IActionResult> ReportsSummary([FromQuery] long? campusId, CancellationToken ct)
        => Ok(new { success = true, data = await service.GetReportsSummaryAsync(HttpContext, campusId, ct) });

    [HttpGet("reports/{reportType}")]
    public async Task<IActionResult> ExportReport(
        string reportType,
        [FromQuery] long? campusId,
        [FromQuery] string format = "json",
        CancellationToken ct = default)
    {
        if (string.Equals(format, "csv", StringComparison.OrdinalIgnoreCase))
        {
            var (fileName, csv) = await service.ExportReportCsvAsync(HttpContext, campusId, reportType, ct);
            return File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", fileName);
        }

        return reportType.Trim().ToLowerInvariant() switch
        {
            "occupancy" => Ok(new { success = true, data = await service.GetReportsSummaryAsync(HttpContext, campusId, ct) }),
            "fees" => Ok(new { success = true, data = await service.ListFeesAsync(HttpContext, campusId, null, null, null, null, 1, 200, ct) }),
            "complaints" => Ok(new { success = true, data = await service.ListComplaintsAsync(HttpContext, campusId, null, null, null, null, null, 1, 200, ct) }),
            "outpasses" => Ok(new { success = true, data = await service.ListOutpassesAsync(HttpContext, campusId, null, null, null, null, 1, 200, ct) }),
            "visitors" => Ok(new { success = true, data = await service.ListVisitorsAsync(HttpContext, campusId, null, null, null, null, 1, 200, ct) }),
            "residents" => Ok(new { success = true, data = await service.ListResidentsAsync(HttpContext, campusId, null, null, null, null, null, null, 1, 200, ct) }),
            _ => BadRequest(new { success = false, message = "Supported report types: occupancy, fees, complaints, outpasses, visitors, residents." })
        };
    }
}
