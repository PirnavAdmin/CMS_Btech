using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Settings;

[ApiController]
[Authorize]
[Route("api/v1/college-settings/global")]
public sealed class CollegeGlobalSettingsController : ControllerBase
{
    private readonly CollegeGlobalSettingsStore _store;
    private readonly ILogger<CollegeGlobalSettingsController> _logger;

    public CollegeGlobalSettingsController(BTech.MultiTenancy.ITenantConnectionFactory configuration, ILogger<CollegeGlobalSettingsController> logger)
    {
        _store = new CollegeGlobalSettingsStore(configuration);
        _logger = logger;
    }

    private async Task<IActionResult> Run(string action, long? requestedCollegeId, Func<long, long, CancellationToken, Task<object>> op, CancellationToken ct = default)
    {
        try
        {
            var collegeId = CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true)!.Value;
            var actorId = CollegeDataScope.Actor(HttpContext);
            var data = await op(collegeId, actorId, ct);
            return Ok(new { success = true, message = $"{action} completed successfully.", data });
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (MySqlException ex) when (ex.Number is 1213 or 1205)
        {
            _logger.LogWarning(ex, "Transient database error during {Action}. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return Conflict(new { success = false, message = "A concurrent global settings update occurred. Please retry." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Global settings action {Action} failed. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Global settings operation failed.", correlationId = HttpContext.TraceIdentifier });
        }
    }

    [HttpGet("number-series")]
    public Task<IActionResult> ListNumberSeries([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("List number series", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.ListNumberSeriesAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpGet("number-series/{seriesId}")]
    public Task<IActionResult> GetNumberSeries(string seriesId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get number series", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetNumberSeriesAsync(resolvedCollege, seriesId, ct);
        }, cancellationToken);

    [HttpPut("number-series/{seriesId}")]
    public Task<IActionResult> SaveNumberSeries(
        string seriesId,
        [FromBody] NumberSeriesUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update number series", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveNumberSeriesAsync(resolvedCollege, actorId, seriesId, request, ct),
        cancellationToken);

    [HttpGet("attendance-policy")]
    public Task<IActionResult> GetAttendancePolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get attendance policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetAttendancePolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("attendance-policy")]
    public Task<IActionResult> SaveAttendancePolicy(
        [FromBody] AttendancePolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update attendance policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveAttendancePolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("exam-policy")]
    public Task<IActionResult> GetExamPolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get exam policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetExamPolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("exam-policy")]
    public Task<IActionResult> SaveExamPolicy(
        [FromBody] ExamPolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update exam policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveExamPolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("fee-policy")]
    public Task<IActionResult> GetFeePolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get fee policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetFeePolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("fee-policy")]
    public Task<IActionResult> SaveFeePolicy(
        [FromBody] FeePolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update fee policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveFeePolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("promotion-policy")]
    public Task<IActionResult> GetPromotionPolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get promotion policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetPromotionPolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("promotion-policy")]
    public Task<IActionResult> SavePromotionPolicy(
        [FromBody] PromotionPolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update promotion policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SavePromotionPolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("hall-ticket-policy")]
    public Task<IActionResult> GetHallTicketPolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get hall ticket policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetHallTicketPolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("hall-ticket-policy")]
    public Task<IActionResult> SaveHallTicketPolicy(
        [FromBody] HallTicketPolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update hall ticket policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveHallTicketPolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("notification-policy")]
    public Task<IActionResult> GetNotificationPolicy([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get notification policy", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetNotificationPolicyAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("notification-policy")]
    public Task<IActionResult> SaveNotificationPolicy(
        [FromBody] NotificationPolicyUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update notification policy", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveNotificationPolicyAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);

    [HttpGet("regulations")]
    public Task<IActionResult> ListRegulations([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("List academic regulations", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.ListRegulationsAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPost("regulations")]
    public Task<IActionResult> CreateRegulation(
        [FromBody] RegulationSaveRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Create academic regulation", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveRegulationAsync(resolvedCollege, null, actorId, request, ct),
        cancellationToken);

    [HttpPut("regulations/{regulationId:long}")]
    public Task<IActionResult> UpdateRegulation(
        long regulationId,
        [FromBody] RegulationSaveRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update academic regulation", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveRegulationAsync(resolvedCollege, regulationId, actorId, request, ct),
        cancellationToken);

    [HttpDelete("regulations/{regulationId:long}")]
    public Task<IActionResult> DeleteRegulation(
        long regulationId,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Delete academic regulation", collegeId, async (resolvedCollege, _, ct) =>
            await _store.DeleteRegulationAsync(resolvedCollege, regulationId, ct),
        cancellationToken);

    [HttpGet("branding")]
    public Task<IActionResult> GetBranding([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get college branding", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetBrandingAsync(resolvedCollege, ct);
        }, cancellationToken);

    [HttpPut("branding")]
    public Task<IActionResult> SaveBranding(
        [FromBody] BrandingUpdateRequest request,
        [FromQuery] long? collegeId = null,
        CancellationToken cancellationToken = default) =>
        Run("Update college branding", collegeId, async (resolvedCollege, actorId, ct) =>
            await _store.SaveBrandingAsync(resolvedCollege, actorId, request, ct),
        cancellationToken);
}
