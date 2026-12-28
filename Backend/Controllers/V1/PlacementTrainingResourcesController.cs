using System.Collections.Concurrent;
using System.Data;
using System.Security.Claims;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/placements/training-resources")]
public sealed class PlacementTrainingResourcesController : ControllerBase
{
    private static readonly ConcurrentDictionary<string, bool> EnsuredDatabases = new(StringComparer.OrdinalIgnoreCase);

    private readonly ITenantConnectionFactory _tenantConnections;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<PlacementTrainingResourcesController> _logger;

    public PlacementTrainingResourcesController(
        ITenantConnectionFactory tenantConnections,
        IWebHostEnvironment env,
        ILogger<PlacementTrainingResourcesController> logger)
    {
        _tenantConnections = tenantConnections;
        _env = env;
        _logger = logger;
    }

    public sealed class TrainingResourceDto
    {
        public long ResourceId { get; set; }
        public long Id => ResourceId;
        public long CollegeId { get; set; }
        public long? CompanyId { get; set; }
        public string? CompanyName { get; set; }
        public long? DriveId { get; set; }
        public string? DriveTitle { get; set; }
        public string? RoleTitle { get; set; }
        public string Title { get; set; } = string.Empty;
        public string ResourceType { get; set; } = "Study Material";
        public string Type => ResourceType;
        public string Visibility { get; set; } = "All Eligible Students";
        public string ContentType { get; set; } = "Link";
        public string? ContentUrl { get; set; }
        public string? Url => ContentUrl;
        public string? FileName { get; set; }
        public string? Notes { get; set; }
        public string Status { get; set; } = "Published";
        public long? CreatedBy { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
    }

    public sealed class SaveTrainingResourceRequest
    {
        public long? CollegeId { get; set; }
        public long? CompanyId { get; set; }
        public string? CompanyName { get; set; }
        public long? DriveId { get; set; }
        public string? DriveTitle { get; set; }
        public string? RoleTitle { get; set; }
        public string? Title { get; set; }
        public string? ResourceType { get; set; }
        public string? Type { get; set; }
        public string? Visibility { get; set; }
        public string? ContentType { get; set; }
        public string? ContentUrl { get; set; }
        public string? Url { get; set; }
        public string? FileName { get; set; }
        public string? Notes { get; set; }
        public string? Status { get; set; }
    }

    public sealed class UpdateResourceStatusRequest
    {
        public string? Status { get; set; }
    }

    private long ActorId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? User.FindFirstValue("user_id")
            ?? User.FindFirstValue("userId");
        if (!long.TryParse(raw, out var id) || id <= 0)
            throw new UnauthorizedAccessException("A valid user identifier is required.");
        return id;
    }

    private async Task<MySqlConnection> OpenEnsuredAsync(CancellationToken ct)
    {
        var db = _tenantConnections.CreateConnection();
        if (db.State != ConnectionState.Open)
            await db.OpenAsync(ct);

        var dbName = db.Database;
        if (string.IsNullOrWhiteSpace(dbName) || !EnsuredDatabases.ContainsKey(dbName))
        {
            await db.ExecuteAsync(new CommandDefinition("""
                CREATE TABLE IF NOT EXISTS placement_training_resources (
                    resource_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    company_id BIGINT NULL,
                    company_name VARCHAR(180) NULL,
                    drive_id BIGINT NULL,
                    drive_title VARCHAR(200) NULL,
                    role_title VARCHAR(180) NULL,
                    title VARCHAR(200) NOT NULL,
                    resource_type VARCHAR(60) NOT NULL DEFAULT 'Study Material',
                    visibility VARCHAR(60) NOT NULL DEFAULT 'All Eligible Students',
                    content_type VARCHAR(30) NOT NULL DEFAULT 'Link',
                    content_url VARCHAR(1000) NULL,
                    file_name VARCHAR(255) NULL,
                    file_path VARCHAR(500) NULL,
                    notes TEXT NULL,
                    status VARCHAR(30) NOT NULL DEFAULT 'Published',
                    created_by BIGINT NULL,
                    updated_by BIGINT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    deleted_at DATETIME NULL,
                    INDEX idx_ptr_college_status (college_id, status, deleted_at),
                    INDEX idx_ptr_company (college_id, company_id),
                    INDEX idx_ptr_drive (college_id, drive_id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
                """, cancellationToken: ct));

            if (!string.IsNullOrWhiteSpace(dbName))
                EnsuredDatabases[dbName] = true;
        }

        return db;
    }

    private const string SelectColumns = """
        resource_id AS ResourceId,
        college_id AS CollegeId,
        company_id AS CompanyId,
        company_name AS CompanyName,
        drive_id AS DriveId,
        drive_title AS DriveTitle,
        role_title AS RoleTitle,
        title AS Title,
        resource_type AS ResourceType,
        visibility AS Visibility,
        content_type AS ContentType,
        content_url AS ContentUrl,
        file_name AS FileName,
        notes AS Notes,
        status AS Status,
        created_by AS CreatedBy,
        created_at AS CreatedAt,
        updated_at AS UpdatedAt
        """;

    [HttpGet]
    [HttpGet("/api/v1/placement-training-resources")]
    public async Task<IActionResult> List(
        [FromQuery] long? collegeId = null,
        [FromQuery] string? search = null,
        [FromQuery] long? companyId = null,
        [FromQuery] string? company = null,
        [FromQuery] string? type = null,
        [FromQuery] string? status = null,
        CancellationToken ct = default)
    {
        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var db = await OpenEnsuredAsync(ct);

        var rows = (await db.QueryAsync<TrainingResourceDto>(new CommandDefinition($"""
            SELECT {SelectColumns}
            FROM placement_training_resources
            WHERE college_id = @collegeId
              AND deleted_at IS NULL
              AND (@companyId IS NULL OR company_id = @companyId)
              AND (@company IS NULL OR @company = '' OR LOWER(COALESCE(company_name, '')) = LOWER(@company))
              AND (@type IS NULL OR @type = '' OR LOWER(resource_type) = LOWER(@type))
              AND (@status IS NULL OR @status = '' OR LOWER(status) = LOWER(@status))
              AND (@search IS NULL OR @search = ''
                   OR LOWER(title) LIKE @pattern
                   OR LOWER(COALESCE(company_name, '')) LIKE @pattern
                   OR LOWER(COALESCE(drive_title, '')) LIKE @pattern
                   OR LOWER(COALESCE(role_title, '')) LIKE @pattern)
            ORDER BY updated_at DESC, resource_id DESC;
            """, new
        {
            collegeId = resolvedCollegeId,
            companyId,
            company = company?.Trim(),
            type = type?.Trim(),
            status = status?.Trim(),
            search = search?.Trim(),
            pattern = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim().ToLowerInvariant()}%"
        }, cancellationToken: ct))).ToList();

        return Ok(new { success = true, message = "Training resources retrieved successfully.", data = rows });
    }

    [HttpGet("/api/v1/student-portal/placements/training-resources")]
    public async Task<IActionResult> ListForStudent(
        [FromQuery] long? collegeId = null,
        [FromQuery] string? search = null,
        [FromQuery] string? type = null,
        CancellationToken ct = default)
    {
        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var db = await OpenEnsuredAsync(ct);

        var rows = (await db.QueryAsync<TrainingResourceDto>(new CommandDefinition($"""
            SELECT {SelectColumns}
            FROM placement_training_resources
            WHERE college_id = @collegeId
              AND deleted_at IS NULL
              AND LOWER(status) = 'published'
              AND (@type IS NULL OR @type = '' OR LOWER(resource_type) = LOWER(@type))
              AND (@search IS NULL OR @search = ''
                   OR LOWER(title) LIKE @pattern
                   OR LOWER(COALESCE(company_name, '')) LIKE @pattern
                   OR LOWER(COALESCE(drive_title, '')) LIKE @pattern
                   OR LOWER(COALESCE(role_title, '')) LIKE @pattern)
            ORDER BY updated_at DESC, resource_id DESC;
            """, new
        {
            collegeId = resolvedCollegeId,
            type = type?.Trim(),
            search = search?.Trim(),
            pattern = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim().ToLowerInvariant()}%"
        }, cancellationToken: ct))).ToList();

        return Ok(new { success = true, message = "Published training resources retrieved successfully.", data = rows });
    }

    [HttpGet("{resourceId:long:min(1)}")]
    [HttpGet("/api/v1/placement-training-resources/{resourceId:long:min(1)}")]
    public async Task<IActionResult> GetById(long resourceId, [FromQuery] long? collegeId = null, CancellationToken ct = default)
    {
        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var db = await OpenEnsuredAsync(ct);

        var row = await db.QuerySingleOrDefaultAsync<TrainingResourceDto>(new CommandDefinition($"""
            SELECT {SelectColumns}
            FROM placement_training_resources
            WHERE resource_id = @resourceId AND college_id = @collegeId AND deleted_at IS NULL
            LIMIT 1;
            """, new { resourceId, collegeId = resolvedCollegeId }, cancellationToken: ct));

        if (row == null)
            return NotFound(new { success = false, message = "Training resource not found." });

        return Ok(new { success = true, message = "Training resource retrieved successfully.", data = row });
    }

    [HttpPost]
    [HttpPost("/api/v1/placement-training-resources")]
    public async Task<IActionResult> Create([FromBody] SaveTrainingResourceRequest request, [FromQuery] long? collegeId = null, CancellationToken ct = default)
    {
        if (request == null)
            return BadRequest(new { success = false, message = "Request payload is required." });

        var title = request.Title?.Trim() ?? string.Empty;
        if (title.Length < 2 || title.Length > 200)
            return BadRequest(new { success = false, message = "Title must be between 2 and 200 characters." });

        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId ?? request.CollegeId, required: true)!.Value;
        var actor = ActorId();
        var resourceType = Clean(request.ResourceType) ?? Clean(request.Type) ?? "Study Material";
        var visibility = Clean(request.Visibility) ?? "All Eligible Students";
        var contentUrl = Clean(request.ContentUrl) ?? Clean(request.Url);
        var contentType = Clean(request.ContentType) ?? (!string.IsNullOrWhiteSpace(contentUrl) ? "Link" : !string.IsNullOrWhiteSpace(request.FileName) ? "File" : "Notes");
        var status = NormalizeStatus(request.Status);

        await using var db = await OpenEnsuredAsync(ct);
        var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO placement_training_resources
                (college_id, company_id, company_name, drive_id, drive_title, role_title, title,
                 resource_type, visibility, content_type, content_url, file_name, notes, status, created_by, updated_by)
            VALUES
                (@collegeId, @companyId, @companyName, @driveId, @driveTitle, @roleTitle, @title,
                 @resourceType, @visibility, @contentType, @contentUrl, @fileName, @notes, @status, @actor, @actor);
            SELECT LAST_INSERT_ID();
            """, new
        {
            collegeId = resolvedCollegeId,
            companyId = request.CompanyId,
            companyName = Clean(request.CompanyName),
            driveId = request.DriveId,
            driveTitle = Clean(request.DriveTitle),
            roleTitle = Clean(request.RoleTitle),
            title,
            resourceType,
            visibility,
            contentType,
            contentUrl,
            fileName = Clean(request.FileName),
            notes = Clean(request.Notes),
            status,
            actor
        }, cancellationToken: ct));

        var created = await db.QuerySingleAsync<TrainingResourceDto>(new CommandDefinition(
            $"SELECT {SelectColumns} FROM placement_training_resources WHERE resource_id = @id;",
            new { id }, cancellationToken: ct));

        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Training resource created successfully.", data = created });
    }

    [HttpPut("{resourceId:long:min(1)}")]
    [HttpPut("/api/v1/placement-training-resources/{resourceId:long:min(1)}")]
    public async Task<IActionResult> Update(long resourceId, [FromBody] SaveTrainingResourceRequest request, [FromQuery] long? collegeId = null, CancellationToken ct = default)
    {
        if (request == null)
            return BadRequest(new { success = false, message = "Request payload is required." });

        var title = request.Title?.Trim() ?? string.Empty;
        if (title.Length < 2 || title.Length > 200)
            return BadRequest(new { success = false, message = "Title must be between 2 and 200 characters." });

        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId ?? request.CollegeId, required: true)!.Value;
        var actor = ActorId();
        var resourceType = Clean(request.ResourceType) ?? Clean(request.Type) ?? "Study Material";
        var visibility = Clean(request.Visibility) ?? "All Eligible Students";
        var contentUrl = Clean(request.ContentUrl) ?? Clean(request.Url);
        var contentType = Clean(request.ContentType) ?? (!string.IsNullOrWhiteSpace(contentUrl) ? "Link" : !string.IsNullOrWhiteSpace(request.FileName) ? "File" : "Notes");
        var status = NormalizeStatus(request.Status);

        await using var db = await OpenEnsuredAsync(ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE placement_training_resources
            SET company_id = @companyId,
                company_name = @companyName,
                drive_id = @driveId,
                drive_title = @driveTitle,
                role_title = @roleTitle,
                title = @title,
                resource_type = @resourceType,
                visibility = @visibility,
                content_type = @contentType,
                content_url = @contentUrl,
                file_name = COALESCE(@fileName, file_name),
                notes = @notes,
                status = @status,
                updated_by = @actor,
                updated_at = UTC_TIMESTAMP()
            WHERE resource_id = @resourceId AND college_id = @collegeId AND deleted_at IS NULL;
            """, new
        {
            resourceId,
            collegeId = resolvedCollegeId,
            companyId = request.CompanyId,
            companyName = Clean(request.CompanyName),
            driveId = request.DriveId,
            driveTitle = Clean(request.DriveTitle),
            roleTitle = Clean(request.RoleTitle),
            title,
            resourceType,
            visibility,
            contentType,
            contentUrl,
            fileName = Clean(request.FileName),
            notes = Clean(request.Notes),
            status,
            actor
        }, cancellationToken: ct));

        if (affected == 0)
            return NotFound(new { success = false, message = "Training resource not found." });

        var updated = await db.QuerySingleAsync<TrainingResourceDto>(new CommandDefinition(
            $"SELECT {SelectColumns} FROM placement_training_resources WHERE resource_id = @resourceId;",
            new { resourceId }, cancellationToken: ct));

        return Ok(new { success = true, message = "Training resource updated successfully.", data = updated });
    }

    [HttpPatch("{resourceId:long:min(1)}/status")]
    [HttpPatch("/api/v1/placement-training-resources/{resourceId:long:min(1)}/status")]
    public async Task<IActionResult> UpdateStatus(long resourceId, [FromBody] UpdateResourceStatusRequest request, [FromQuery] long? collegeId = null, CancellationToken ct = default)
    {
        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        var status = NormalizeStatus(request?.Status);
        var actor = ActorId();

        await using var db = await OpenEnsuredAsync(ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE placement_training_resources
            SET status = @status, updated_by = @actor, updated_at = UTC_TIMESTAMP()
            WHERE resource_id = @resourceId AND college_id = @collegeId AND deleted_at IS NULL;
            """, new { resourceId, collegeId = resolvedCollegeId, status, actor }, cancellationToken: ct));

        if (affected == 0)
            return NotFound(new { success = false, message = "Training resource not found." });

        return Ok(new { success = true, message = $"Training resource marked as {status}.", data = new { resourceId, status } });
    }

    [HttpDelete("{resourceId:long:min(1)}")]
    [HttpDelete("/api/v1/placement-training-resources/{resourceId:long:min(1)}")]
    public async Task<IActionResult> Delete(long resourceId, [FromQuery] long? collegeId = null, CancellationToken ct = default)
    {
        var resolvedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        var actor = ActorId();

        await using var db = await OpenEnsuredAsync(ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE placement_training_resources
            SET deleted_at = UTC_TIMESTAMP(), updated_by = @actor, updated_at = UTC_TIMESTAMP()
            WHERE resource_id = @resourceId AND college_id = @collegeId AND deleted_at IS NULL;
            """, new { resourceId, collegeId = resolvedCollegeId, actor }, cancellationToken: ct));

        if (affected == 0)
            return NotFound(new { success = false, message = "Training resource not found." });

        return Ok(new { success = true, message = "Training resource deleted successfully." });
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string NormalizeStatus(string? status) =>
        status?.Trim().ToLowerInvariant() switch
        {
            "draft" => "Draft",
            "archived" => "Archived",
            _ => "Published"
        };
}
