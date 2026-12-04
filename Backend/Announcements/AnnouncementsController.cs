using System.Globalization;
using System.Net.Mime;
using System.Text.Json;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Announcements;

[ApiController]
[Authorize]
[Route("api/v1/announcements")]
public sealed class AnnouncementsController : ControllerBase
{
    private readonly AnnouncementStore _store;
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<AnnouncementsController> _logger;

    public AnnouncementsController(
        IConfiguration configuration,
        IWebHostEnvironment environment,
        ILogger<AnnouncementsController> logger)
    {
        _store = new AnnouncementStore(configuration);
        _environment = environment;
        _logger = logger;
    }

    private async Task<IActionResult> Run(string action, long? requestedCollegeId, Func<long, long, CancellationToken, Task<object>> op, int okStatus = 200, CancellationToken ct = default)
    {
        try
        {
            var collegeId = CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true)!.Value;
            var actor = CollegeDataScope.Actor(HttpContext);
            var data = await op(collegeId, actor, ct);
            return StatusCode(okStatus, new { success = true, message = $"{action} completed successfully.", data });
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

    private async Task<IActionResult> RunFile(string action, long? requestedCollegeId, Func<long, long, CancellationToken, Task<IActionResult>> op, CancellationToken ct = default)
    {
        try
        {
            var collegeId = CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true)!.Value;
            var actor = CollegeDataScope.Actor(HttpContext);
            return await op(collegeId, actor, ct);
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (AnnouncementApiException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Announcement file action {Action} failed. TraceId={TraceId}", action, HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Announcement attachment operation failed.", correlationId = HttpContext.TraceIdentifier });
        }
    }

    private IActionResult ServePdf(string physicalPath, string originalFileName, string? disposition)
    {
        var safeName = Path.GetFileName((originalFileName ?? "announcement-attachment.pdf").Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(safeName)) safeName = "announcement-attachment.pdf";
        Response.Headers["X-Content-Type-Options"] = "nosniff";

        if (string.Equals(disposition?.Trim(), "inline", StringComparison.OrdinalIgnoreCase))
        {
            Response.Headers.ContentDisposition = new ContentDisposition
            {
                Inline = true,
                FileName = safeName,
            }.ToString();
            return PhysicalFile(physicalPath, "application/pdf");
        }

        return PhysicalFile(physicalPath, "application/pdf", safeName);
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
        CancellationToken cancellationToken = default) =>
        Run("List announcements", collegeId, async (resolvedCollege, actor, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.ListPortalAsync(HttpContext, resolvedCollege, actor, search, category, priority, status, audience, page, pageSize, ct);
        }, 200, cancellationToken);

    [HttpGet("{announcementId:long:min(1)}")]
    public Task<IActionResult> Get(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Get announcement", collegeId, async (resolvedCollege, actor, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.GetPortalAsync(HttpContext, resolvedCollege, actor, announcementId, ct);
        }, 200, cancellationToken);

    [HttpGet("{announcementId:long:min(1)}/attachment")]
    public Task<IActionResult> GetPortalAttachment(
        long announcementId,
        [FromQuery] long? collegeId = null,
        [FromQuery] long? attachmentId = null,
        [FromQuery] string? disposition = "attachment",
        CancellationToken cancellationToken = default) =>
        RunFile("Get announcement attachment", collegeId, async (resolvedCollege, actor, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            var file = await _store.GetAttachmentForPortalAsync(HttpContext, resolvedCollege, actor, announcementId, attachmentId, _environment, ct);
            return ServePdf(file.PhysicalPath, file.OriginalFileName, disposition);
        }, cancellationToken);

    [HttpPatch("{announcementId:long:min(1)}/read")]
    [HttpPost("{announcementId:long:min(1)}/read")]
    public Task<IActionResult> MarkRead(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default) =>
        Run("Mark announcement read", collegeId, async (resolvedCollege, actor, ct) =>
        {
            await _store.MarkReadAsync(HttpContext, resolvedCollege, actor, announcementId, ct);
            return new { announcementId, isRead = true };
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

    [HttpGet("manage/reference-preview")]
    public Task<IActionResult> PreviewReferenceNo(
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null,
        [FromQuery] string? category = null,
        [FromQuery] DateTime? publishedOn = null,
        CancellationToken cancellationToken = default) =>
        Run("Preview circular reference number", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            return await _store.PreviewReferenceNoAsync(resolvedCollege, academicYearId, category, publishedOn, ct);
        }, 200, cancellationToken);

    [HttpGet("manage/{announcementId:long:min(1)}/attachment")]
    public Task<IActionResult> GetManageAttachment(
        long announcementId,
        [FromQuery] long? collegeId = null,
        [FromQuery] long? attachmentId = null,
        [FromQuery] string? disposition = "attachment",
        CancellationToken cancellationToken = default) =>
        RunFile("Get managed announcement attachment", collegeId, async (resolvedCollege, _, ct) =>
        {
            Response.Headers.CacheControl = "no-store";
            var file = await _store.GetAttachmentForManageAsync(resolvedCollege, announcementId, attachmentId, _environment, ct);
            return ServePdf(file.PhysicalPath, file.OriginalFileName, disposition);
        }, cancellationToken);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true,
    };

    private async Task<(SaveAnnouncementRequest Request, IFormFile? File)> ReadSaveRequestAsync(CancellationToken ct)
    {
        if (Request.HasFormContentType)
        {
            var form = await Request.ReadFormAsync(ct);
            static string? Str(IFormCollection f, string key) =>
                f.TryGetValue(key, out var val) && !string.IsNullOrWhiteSpace(val.ToString()) ? val.ToString() : null;
            static long? Long(IFormCollection f, string key) =>
                long.TryParse(Str(f, key), NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) ? n : null;
            static bool Bool(IFormCollection f, string key) =>
                bool.TryParse(Str(f, key), out var b) && b;
            static DateTime? Dt(IFormCollection f, string key) =>
                DateTime.TryParse(Str(f, key), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var d) ? d : null;

            var req = new SaveAnnouncementRequest
            {
                CollegeId = Long(form, "collegeId"),
                AcademicYearId = Long(form, "academicYearId"),
                Title = Str(form, "title") ?? string.Empty,
                Description = Str(form, "description"),
                Message = Str(form, "message"),
                Category = Str(form, "category"),
                Priority = Str(form, "priority"),
                IsImportant = Bool(form, "isImportant"),
                IsHoliday = Bool(form, "isHoliday"),
                HolidayDate = Dt(form, "holidayDate"),
                HolidayEndDate = Dt(form, "holidayEndDate"),
                TargetAudience = Str(form, "targetAudience"),
                CourseId = Long(form, "courseId"),
                BranchId = Long(form, "branchId"),
                SemesterId = Long(form, "semesterId"),
                DepartmentId = Long(form, "departmentId"),
                ReferenceNo = Str(form, "referenceNo"),
                PublishedOn = Dt(form, "publishedOn"),
                ValidTill = Dt(form, "validTill"),
                Status = Str(form, "status"),
                RemoveAttachment = Bool(form, "removeAttachment"),
            };

            var file = form.Files.GetFile("file") ?? (form.Files.Count > 0 ? form.Files[0] : null);
            return (req, file);
        }

        SaveAnnouncementRequest? jsonReq;
        try
        {
            jsonReq = await JsonSerializer.DeserializeAsync<SaveAnnouncementRequest>(Request.Body, JsonOptions, ct);
        }
        catch (JsonException)
        {
            throw new AnnouncementApiException(400, "INVALID_JSON", "Invalid announcement request payload.");
        }

        if (jsonReq is null)
            throw new AnnouncementApiException(400, "EMPTY_REQUEST", "Announcement request body is required.");

        return (jsonReq, null);
    }

    [HttpPost("manage")]
    [RequestSizeLimit(AnnouncementFiles.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = AnnouncementFiles.MaxRequestBytes)]
    public async Task<IActionResult> Create([FromQuery] long? collegeId = null, CancellationToken cancellationToken = default)
    {
        try
        {
            var (request, file) = await ReadSaveRequestAsync(cancellationToken);
            return await Run("Create announcement", request.CollegeId ?? collegeId, async (resolvedCollege, actor, ct) =>
                await _store.SaveAsync(resolvedCollege, actor, null, request, file, _environment, ct),
            201, cancellationToken);
        }
        catch (AnnouncementApiException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
    }

    [HttpPut("manage/{announcementId:long:min(1)}")]
    [RequestSizeLimit(AnnouncementFiles.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = AnnouncementFiles.MaxRequestBytes)]
    public async Task<IActionResult> Update(long announcementId, [FromQuery] long? collegeId = null, CancellationToken cancellationToken = default)
    {
        try
        {
            var (request, file) = await ReadSaveRequestAsync(cancellationToken);
            return await Run("Update announcement", request.CollegeId ?? collegeId, async (resolvedCollege, actor, ct) =>
                await _store.SaveAsync(resolvedCollege, actor, announcementId, request, file, _environment, ct),
            200, cancellationToken);
        }
        catch (AnnouncementApiException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, code = ex.Code, message = ex.Message });
        }
    }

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
