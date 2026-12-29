using BTech.Services;
using BTech.DocumentManagement;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Announcements;

[ApiController]
[Authorize]
[Route("api/v1/announcements")]
public sealed class AnnouncementsController : ControllerBase
{
    private const int MaxPdfBytes = 5 * 1024 * 1024;
    private const int MaxMultipartBytes = MaxPdfBytes + 128 * 1024;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly AnnouncementStore _store;
    private readonly ILogger<AnnouncementsController> _logger;
    private bool DepartmentHead => CollegeDataScope.HasRole(HttpContext, "HOD") &&
        !CollegeDataScope.IsSuper(HttpContext) && !CollegeDataScope.HasRole(HttpContext, "COLLEGE_ADMIN") &&
        !CollegeDataScope.HasRole(HttpContext, "PRINCIPAL");

    public AnnouncementsController(BTech.MultiTenancy.ITenantConnectionFactory configuration, ILogger<AnnouncementsController> logger, IWebHostEnvironment env)
    {
        _store = new AnnouncementStore(configuration);
        _logger = logger;
    }

    private async Task<IActionResult> Run(string action, long? requestedCollegeId, Func<long, long, CancellationToken, Task<object>> op, int okStatus = 200, CancellationToken ct = default)
    {
        try
        {
            var collegeId = CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true)!.Value;
            var actor = CollegeDataScope.Actor(HttpContext);
            if (DepartmentHead && ControllerContext.ActionDescriptor.ActionName is
                nameof(ListManage) or nameof(Update) or nameof(UpdateStatus) or nameof(Delete))
                return Forbid();
            var data = await op(collegeId, actor, ct);
            return data is IActionResult result ? result : StatusCode(okStatus, new { success = true, message = $"{action} completed successfully.", data });
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (AnnouncementApiException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (MySqlException ex) when (ex.Number is 1451 or 1452 or 1062 or 1213 or 1205)
        {
            _logger.LogWarning(ex, "Announcement database constraint for {Action}. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return Conflict(new { success = false, message = "Referenced college or academic record is unavailable or a concurrent update occurred." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Announcement action {Action} failed. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Announcement operation failed.", correlationId = HttpContext.TraceIdentifier });
        }
    }

    [HttpGet]
    public Task<IActionResult> List(
        [FromQuery] long? collegeId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? category = null,
        [FromQuery] string? priority = null,
        [FromQuery] string? status = null,
        [FromQuery] string? audience = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 100,
        [FromQuery] bool? isRead = null,
        CancellationToken cancellationToken = default) =>
        Run("List announcements", collegeId, async (resolvedCollege, actor, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.ListPortalAsync(HttpContext, resolvedCollege, actor, search, category, priority, status, audience, page, pageSize, isRead, ct);
        }, 200, cancellationToken);

    [HttpGet("{announcementId:long:min(1)}")]
    public Task<IActionResult> Get(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get announcement", collegeId, async (resolvedCollege, actor, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetPortalAsync(HttpContext, resolvedCollege, actor, announcementId, ct);
        }, 200, cancellationToken);

    [HttpPatch("{announcementId:long:min(1)}/read")]
    [HttpPost("{announcementId:long:min(1)}/read")]
    public Task<IActionResult> MarkRead(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Mark announcement read", collegeId, async (resolvedCollege, actor, ct) =>
        {
            await _store.SetReadAsync(HttpContext, resolvedCollege, actor, announcementId, true, ct);
            return new { announcementId, isRead = true };
        }, 200, cancellationToken);

    [HttpPatch("{announcementId:long:min(1)}/unread")]
    public Task<IActionResult> MarkUnread(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Mark announcement unread", collegeId, async (resolvedCollege, actor, ct) =>
        {
            await _store.SetReadAsync(HttpContext, resolvedCollege, actor, announcementId, false, ct);
            return new { announcementId, isRead = false };
        }, 200, cancellationToken);

    [HttpPatch("read-all")]
    [HttpPost("read-all")]
    public Task<IActionResult> MarkAllRead([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Mark all announcements read", collegeId, async (resolvedCollege, actor, ct) =>
        {
            var marked = await _store.MarkAllReadAsync(HttpContext, resolvedCollege, actor, ct);
            return new { markedCount = marked };
        }, 200, cancellationToken);

    [HttpGet("manage")]
    public Task<IActionResult> ListManage(
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? category = null,
        [FromQuery] string? audience = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 100,
        CancellationToken cancellationToken = default) =>
        Run("List admin announcements", collegeId, async (resolvedCollege, actor, ct) =>
            await _store.ListManageAsync(resolvedCollege, actor, academicYearId, search, category, audience, status, from, to, page, pageSize, ct),
        200, cancellationToken);

    [HttpPost("manage")]
    public Task<IActionResult> Create([FromBody] SaveAnnouncementRequest request, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Create announcement", request.CollegeId ?? collegeId, async (resolvedCollege, actor, ct) =>
            await _store.SaveAsync(resolvedCollege, actor, null, request, ct, departmentHead: DepartmentHead),
        201, cancellationToken);

    [HttpPut("manage/{announcementId:long:min(1)}")]
    public Task<IActionResult> Update(long announcementId, [FromBody] SaveAnnouncementRequest request, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Update announcement", request.CollegeId ?? collegeId, async (resolvedCollege, actor, ct) =>
            await _store.SaveAsync(resolvedCollege, actor, announcementId, request, ct),
        200, cancellationToken);

    [HttpPost("manage/with-pdf")]
    [HttpPut("manage/{announcementId:long:min(1)}/with-pdf")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxMultipartBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxMultipartBytes)]
    public Task<IActionResult> SaveWithPdf([FromRoute] long? announcementId, [FromForm] string payload,
        IFormFile pdf, [FromQuery] long? collegeId, CancellationToken cancellationToken) =>
        Run("Save announcement with PDF", collegeId, async (resolvedCollege, actor, ct) =>
        {
            SaveAnnouncementRequest request;
            try
            {
                request = JsonSerializer.Deserialize<SaveAnnouncementRequest>(payload, JsonOptions)
                    ?? throw new JsonException();
            }
            catch (JsonException)
            {
                throw new AnnouncementApiException(400, "INVALID_ANNOUNCEMENT", "Invalid announcement details.");
            }

            if (pdf.Length > MaxPdfBytes || !string.Equals(Path.GetExtension(pdf.FileName), ".pdf", StringComparison.OrdinalIgnoreCase))
                throw new AnnouncementApiException(400, "INVALID_ANNOUNCEMENT_PDF", "Choose a PDF up to 5 MB with a valid file name.");

            DocumentFileValidator.ValidatedFile file;
            try
            {
                file = await DocumentFileValidator.ValidateAsync(pdf, ct);
            }
            catch (DocumentApiException ex)
            {
                throw new AnnouncementApiException(ex.StatusCode, "INVALID_ANNOUNCEMENT_PDF", ex.Message);
            }

            return await _store.SaveAsync(resolvedCollege, actor, announcementId, request, ct, new AnnouncementPdf(file.OriginalName, file.Bytes), DepartmentHead);
        }, announcementId.HasValue ? 200 : 201, cancellationToken);

    [HttpGet("{announcementId:long:min(1)}/pdf")]
    public Task<IActionResult> DownloadPdf(long announcementId, [FromQuery] long? collegeId, CancellationToken cancellationToken) =>
        Run("Download announcement PDF", collegeId, async (resolvedCollege, actor, ct) =>
        {
            var pdf = await _store.GetPdfAsync(HttpContext, resolvedCollege, actor, announcementId, ct);
            Response.Headers.CacheControl = "private, no-store";
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return File(pdf.Content, "application/pdf", pdf.FileName);
        }, ct: cancellationToken);

    [HttpPatch("manage/{announcementId:long:min(1)}/status")]
    public Task<IActionResult> UpdateStatus(long announcementId, [FromBody] AnnouncementStatusRequest request, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Update announcement status", request.CollegeId ?? collegeId, async (resolvedCollege, actor, ct) =>
            await _store.UpdateStatusAsync(resolvedCollege, actor, announcementId, request.Status, ct),
        200, cancellationToken);

    [HttpDelete("manage/{announcementId:long:min(1)}")]
    public Task<IActionResult> Delete(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Delete announcement", collegeId, async (resolvedCollege, actor, ct) =>
        {
            await _store.DeleteAsync(resolvedCollege, actor, announcementId, ct);
            return new { deleted = true, announcementId };
        }, 200, cancellationToken);
}
