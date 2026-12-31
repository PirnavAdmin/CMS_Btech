using BTech.DTOs.Placements;
using BTech.DocumentManagement;
using BTech.MultiTenancy;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/placement-drive-papers")]
public sealed class PlacementTrainingResourcesController(
    ITenantConnectionFactory connections,
    IWebHostEnvironment environment,
    ILogger<PlacementTrainingResourcesController> logger) : ControllerBase
{
    private const long MaxFileBytes = DocumentFileValidator.MaxFileBytes;
    private const long MaxRequestBytes = DocumentFileValidator.MaxRequestBytes;

    private static readonly HashSet<string> ResourceTypes = new(StringComparer.Ordinal)
    {
        "PREVIOUS_QUESTION_PAPER",
        "APTITUDE",
        "CODING",
        "INTERVIEW_QUESTIONS",
        "TRAINING_VIDEO",
        "OTHER"
    };

    private static readonly HashSet<string> Visibilities = new(StringComparer.Ordinal)
    {
        "ALL_STUDENTS",
        "ELIGIBLE_BRANCHES",
        "APPLIED_STUDENTS"
    };

    private MySqlConnection Connection() => connections.CreateConnection();

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? search,
        [FromQuery] long? companyId,
        [FromQuery] string? type,
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = Connection();
        await db.OpenAsync(ct);

        var rows = await db.QueryAsync<PlacementTrainingResourceDto>(
            new CommandDefinition(SelectSql + """
                WHERE r.college_id=@CollegeId AND r.deleted_at IS NULL
                  AND (@CompanyId IS NULL OR r.company_id=@CompanyId)
                  AND (@Type IS NULL OR r.resource_type=@Type)
                  AND (@Status IS NULL OR r.resource_status=@Status)
                  AND (@Search IS NULL OR r.title LIKE CONCAT('%',@Search,'%')
                       OR r.job_role LIKE CONCAT('%',@Search,'%')
                       OR co.company_name LIKE CONCAT('%',@Search,'%'))
                ORDER BY co.company_name,r.title,r.resource_id
                """,
                new
                {
                    CollegeId = collegeId,
                    CompanyId = companyId,
                    Type = NormalizeFilter(type),
                    Status = NormalizeFilter(status),
                    Search = NormalizeFilter(search)
                },
                cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpGet("drives/{driveId:long}")]
    public async Task<IActionResult> ForDrive(long driveId, CancellationToken ct)
    {
        if (driveId <= 0)
            return BadRequest(new { success = false, message = "Drive ID must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = Connection();
        await db.OpenAsync(ct);

        var companyId = await db.ExecuteScalarAsync<long?>(
            new CommandDefinition(
                """
                SELECT company_id
                FROM placement_drives
                WHERE drive_id=@DriveId
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                """,
                new { DriveId = driveId, CollegeId = collegeId },
                cancellationToken: ct));

        if (!companyId.HasValue)
            return NotFound(new { success = false, message = "Drive not found." });

        var rows = await db.QueryAsync<PlacementTrainingResourceDto>(
            new CommandDefinition(SelectSql + """
                WHERE r.college_id=@CollegeId
                  AND r.company_id=@CompanyId
                  AND r.deleted_at IS NULL
                ORDER BY r.drive_id IS NULL DESC,r.title,r.resource_id
                """,
                new { CollegeId = collegeId, CompanyId = companyId },
                cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    // Compatibility for the existing per-drive PDF upload dialog.
    // New resources start unpublished and can be published from the Training & Resources screen.
    [HttpPost("drives/{driveId:long}")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public async Task<IActionResult> AddDrivePaper(long driveId, [FromForm] string title,
    IFormFile file, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

        await using var db = Connection();
        await db.OpenAsync(ct);

        var drive = await db.QuerySingleOrDefaultAsync<DriveRow>(
            new CommandDefinition(
                """
                SELECT
                    company_id AS CompanyId,
                    job_title AS JobTitle
                FROM placement_drives
                WHERE drive_id=@DriveId
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                """,
                new
                {
                    DriveId = driveId,
                    CollegeId = collegeId
                },
                cancellationToken: ct));

        if (drive == null)
        {
            return NotFound(new
            {
                success = false,
                message = "Drive not found."
            });
        }

        return await CreateInternal(
            new PlacementTrainingResourceForm
            {
                Title = title,
                CompanyId = drive.CompanyId,
                DriveId = driveId,
                JobRole = drive.JobTitle,
                Type = "PREVIOUS_QUESTION_PAPER",
                Visibility = "ALL_STUDENTS",
                File = file
            },
            autoPublish: true,
            ct);
    }

    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public Task<IActionResult> Create(
        [FromForm] PlacementTrainingResourceForm form,
        CancellationToken ct)
        => CreateInternal(form, autoPublish: false, ct);

    private async Task<IActionResult> CreateInternal(
        PlacementTrainingResourceForm form,
        bool autoPublish,
        CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);

        var validation = await ValidateForm(form, collegeId, ct);

        if (validation.Error != null)
        {
            return BadRequest(new
            {
                success = false,
                message = validation.Error
            });
        }

        var file = validation.File;
        string? storedPath = null;

        try
        {
            if (file != null)
                storedPath = await StoreFile(collegeId, file, ct);

            await using var db = Connection();
            await db.OpenAsync(ct);

            var initialStatus = autoPublish ? "PUBLISHED" : "DRAFT";
            var id = await db.ExecuteScalarAsync<long>(
                new CommandDefinition(
                    """
                    INSERT INTO placement_training_resources
                        (college_id,company_id,drive_id,title,job_role,resource_type,description,visibility,
                         external_url,stored_file_path,original_file_name,file_content_type,file_size,resource_status,published_at,created_by)
                    VALUES
                        (@CollegeId,@CompanyId,@DriveId,@Title,@JobRole,@Type,@Description,@Visibility,
                         @Link,@StoredPath,@FileName,@ContentType,@FileSize,@InitialStatus,
                         CASE WHEN @InitialStatus='PUBLISHED' THEN UTC_TIMESTAMP() ELSE NULL END,@Actor);

                    SELECT LAST_INSERT_ID();
                    """,
                    new
                    {
                        CollegeId = collegeId,
                        form.CompanyId,
                        form.DriveId,
                        Title = form.Title.Trim(),
                        JobRole = Clean(form.JobRole),
                        Type = Normalize(form.Type),
                        Description = Clean(form.Description),
                        Visibility = Normalize(form.Visibility),
                        Link = Clean(form.Link),
                        StoredPath = storedPath,
                        FileName = file?.OriginalName,
                        ContentType = file?.MimeType,
                        FileSize = file?.Bytes.LongLength,
                        InitialStatus = initialStatus,
                        Actor = actor
                    },
                    cancellationToken: ct));

            if (autoPublish)
            {
                await NotifyResourcePublished(db, null!, collegeId, actor, new StatusRow
                {
                    ResourceId = id,
                    CompanyId = form.CompanyId,
                    DriveId = form.DriveId,
                    Title = form.Title.Trim(),
                    ResourceType = Normalize(form.Type),
                    Visibility = Normalize(form.Visibility),
                    StoredPath = storedPath,
                    Link = Clean(form.Link)
                }, ct);
            }

            var row = await GetManagerResource(db, collegeId, id, ct);

            return CreatedAtAction(
                nameof(Download),
                new { id },
                new { success = true, data = row });
        }
        catch
        {
            DeleteStoredFile(collegeId, storedPath);
            throw;
        }
    }

    [HttpPut("{id:long}")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    public async Task<IActionResult> Update(
        long id,
        [FromForm] PlacementTrainingResourceForm form,
        CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest(new { success = false, message = "Resource ID must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);

        var validation = await ValidateForm(form, collegeId, ct);

        if (validation.Error != null)
        {
            return BadRequest(new
            {
                success = false,
                message = validation.Error
            });
        }

        await using var db = Connection();
        await db.OpenAsync(ct);

        var existing = await db.QuerySingleOrDefaultAsync<StoredResource>(
            new CommandDefinition(
                """
                SELECT
                    resource_id AS ResourceId,
                    stored_file_path AS StoredPath,
                    original_file_name AS FileName,
                    file_content_type AS ContentType,
                    file_size AS FileSize
                FROM placement_training_resources
                WHERE resource_id=@Id
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                FOR UPDATE
                """,
                new { Id = id, CollegeId = collegeId },
                cancellationToken: ct));

        if (existing == null)
        {
            return NotFound(new
            {
                success = false,
                message = "Resource not found."
            });
        }

        if (validation.File == null &&
            string.IsNullOrWhiteSpace(form.Link) &&
            string.IsNullOrWhiteSpace(existing.StoredPath))
        {
            return BadRequest(new
            {
                success = false,
                message = "Add a file or a link before saving."
            });
        }

        string? newPath = null;

        try
        {
            if (validation.File != null)
                newPath = await StoreFile(collegeId, validation.File, ct);

            await db.ExecuteAsync(
                new CommandDefinition(
                    """
                    UPDATE placement_training_resources
                    SET company_id=@CompanyId,
                        drive_id=@DriveId,
                        title=@Title,
                        job_role=@JobRole,
                        resource_type=@Type,
                        description=@Description,
                        visibility=@Visibility,
                        external_url=@Link,
                        stored_file_path=COALESCE(@NewPath,stored_file_path),
                        original_file_name=COALESCE(@NewFileName,original_file_name),
                        file_content_type=COALESCE(@NewContentType,file_content_type),
                        file_size=COALESCE(@NewFileSize,file_size),
                        updated_by=@Actor,
                        updated_at=UTC_TIMESTAMP()
                    WHERE resource_id=@Id
                      AND college_id=@CollegeId
                      AND deleted_at IS NULL
                    """,
                    new
                    {
                        Id = id,
                        CollegeId = collegeId,
                        form.CompanyId,
                        form.DriveId,
                        Title = form.Title.Trim(),
                        JobRole = Clean(form.JobRole),
                        Type = Normalize(form.Type),
                        Description = Clean(form.Description),
                        Visibility = Normalize(form.Visibility),
                        Link = Clean(form.Link),
                        NewPath = newPath,
                        NewFileName = validation.File?.OriginalName,
                        NewContentType = validation.File?.MimeType,
                        NewFileSize = validation.File?.Bytes.LongLength,
                        Actor = actor
                    },
                    cancellationToken: ct));

            if (newPath != null)
                DeleteStoredFile(collegeId, existing.StoredPath);

            return Ok(new
            {
                success = true,
                data = await GetManagerResource(db, collegeId, id, ct)
            });
        }
        catch
        {
            DeleteStoredFile(collegeId, newPath);
            throw;
        }
    }

    [HttpDelete("{id:long}")]
    public async Task<IActionResult> Delete(long id, CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest(new { success = false, message = "Resource ID must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);

        await using var db = Connection();
        await db.OpenAsync(ct);

        var row = await db.QuerySingleOrDefaultAsync<DeleteRow>(
            new CommandDefinition(
                """
                SELECT
                    resource_id AS ResourceId,
                    stored_file_path AS StoredPath
                FROM placement_training_resources
                WHERE resource_id=@Id
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                """,
                new { Id = id, CollegeId = collegeId },
                cancellationToken: ct));

        if (row == null)
        {
            return NotFound(new
            {
                success = false,
                message = "Resource not found."
            });
        }

        await db.ExecuteAsync(
            new CommandDefinition(
                """
                UPDATE placement_training_resources
                SET deleted_at=UTC_TIMESTAMP(),
                    deleted_by=@Actor
                WHERE resource_id=@Id
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                """,
                new
                {
                    Id = id,
                    CollegeId = collegeId,
                    Actor = actor
                },
                cancellationToken: ct));

        DeleteStoredFile(collegeId, row.StoredPath);

        return Ok(new
        {
            success = true,
            data = new
            {
                resourceId = id,
                deleted = true
            }
        });
    }

    [HttpPatch("{id:long}/publish")]
    public Task<IActionResult> Publish(long id, CancellationToken ct)
        => SetStatus(id, "PUBLISHED", ct);

    [HttpPatch("{id:long}/unpublish")]
    public Task<IActionResult> Unpublish(long id, CancellationToken ct)
        => SetStatus(id, "UNPUBLISHED", ct);

    [HttpGet("student")]
    public async Task<IActionResult> StudentList(
        [FromQuery] string? search,
        CancellationToken ct)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return Forbid();

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var userId = CollegeDataScope.Actor(HttpContext);

        await using var db = Connection();
        await db.OpenAsync(ct);

        var studentId = await FindStudent(db, collegeId, userId, ct);

        if (studentId == null)
        {
            return Ok(new
            {
                success = true,
                data = Array.Empty<PlacementTrainingResourceDto>()
            });
        }

        var rows = await db.QueryAsync<PlacementTrainingResourceDto>(
            new CommandDefinition(SelectSql + """
                WHERE r.college_id=@CollegeId
                  AND r.deleted_at IS NULL
                  AND r.resource_status='PUBLISHED'
                  AND (@Search IS NULL OR r.title LIKE CONCAT('%',@Search,'%')
                       OR r.job_role LIKE CONCAT('%',@Search,'%')
                       OR co.company_name LIKE CONCAT('%',@Search,'%'))
                  AND (
                    r.visibility='ALL_STUDENTS'
                    OR (r.visibility='ELIGIBLE_BRANCHES' AND EXISTS (
                        SELECT 1
                        FROM placement_drives audience_drive
                        JOIN placement_eligibility e
                            ON e.drive_id=audience_drive.drive_id
                        JOIN placement_eligibility_rules rule
                            ON rule.eligibility_rule_id=e.matched_rule_id
                           AND rule.drive_id=audience_drive.drive_id
                           AND rule.status=1
                           AND rule.deleted_at IS NULL
                        JOIN students st
                            ON st.student_id=e.student_id
                           AND st.college_id=audience_drive.college_id
                        WHERE audience_drive.college_id=r.college_id
                          AND audience_drive.company_id=r.company_id
                          AND audience_drive.deleted_at IS NULL
                          AND audience_drive.drive_status<>'DRAFT'
                          AND audience_drive.drive_status<>'CANCELLED'
                          AND e.student_id=@StudentId
                          AND e.eligibility_status='ELIGIBLE'
                          AND e.deleted_at IS NULL
                          AND (rule.course_id IS NULL OR rule.course_id=st.course_id)
                          AND (rule.branch_id IS NULL OR rule.branch_id=st.branch_id)
                    ))
                    OR (r.visibility='APPLIED_STUDENTS' AND EXISTS (
                        SELECT 1
                        FROM placement_applications a
                        JOIN placement_drives audience_drive
                            ON audience_drive.drive_id=a.drive_id
                        WHERE a.student_id=@StudentId
                          AND a.deleted_at IS NULL
                          AND audience_drive.college_id=r.college_id
                          AND audience_drive.company_id=r.company_id
                          AND audience_drive.deleted_at IS NULL
                          AND audience_drive.drive_status<>'DRAFT'
                          AND audience_drive.drive_status<>'CANCELLED'
                    ))
                  )
                ORDER BY co.company_name,r.title,r.resource_id
                """,
                new
                {
                    CollegeId = collegeId,
                    StudentId = studentId,
                    Search = NormalizeFilter(search)
                },
                cancellationToken: ct));

        return Ok(new { success = true, data = rows });
    }

    [HttpGet("student/{id:long}/download")]
    public Task<IActionResult> StudentDownload(long id, CancellationToken ct)
        => DownloadCore(id, true, ct);

    [HttpGet("{id:long}/download")]
    public Task<IActionResult> Download(long id, CancellationToken ct)
        => DownloadCore(id, false, ct);

    private async Task<IActionResult> SetStatus(
        long id,
        string status,
        CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest(new { success = false, message = "Resource ID must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var actor = CollegeDataScope.Actor(HttpContext);

        await using var db = Connection();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);

        var resource = await db.QuerySingleOrDefaultAsync<StatusRow>(
            new CommandDefinition(
                """
                SELECT
                    resource_id AS ResourceId,
                    company_id AS CompanyId,
                    drive_id AS DriveId,
                    title,
                    resource_type AS ResourceType,
                    visibility,
                    stored_file_path AS StoredPath,
                    external_url AS Link
                FROM placement_training_resources
                WHERE resource_id=@Id
                  AND college_id=@CollegeId
                  AND deleted_at IS NULL
                FOR UPDATE
                """,
                new { Id = id, CollegeId = collegeId },
                tx,
                cancellationToken: ct));

        if (resource == null)
        {
            return NotFound(new
            {
                success = false,
                message = "Resource not found."
            });
        }

        if (status == "PUBLISHED")
        {
            if (resource.StoredPath == null && resource.Link == null)
            {
                return Conflict(new
                {
                    success = false,
                    message = "Add a file or link before publishing this resource."
                });
            }

            await NotifyResourcePublished(db, tx, collegeId, actor, resource, ct);
        }

        await db.ExecuteAsync(
            new CommandDefinition(
                """
                UPDATE placement_training_resources
                SET resource_status=@Status,
                    updated_by=@Actor,
                    updated_at=UTC_TIMESTAMP()
                WHERE resource_id=@Id
                  AND college_id=@CollegeId
                """,
                new
                {
                    Id = id,
                    CollegeId = collegeId,
                    Status = status,
                    Actor = actor
                },
                tx,
                cancellationToken: ct));

        await tx.CommitAsync(ct);

        return Ok(new
        {
            success = true,
            data = await GetManagerResource(db, collegeId, id, ct)
        });
    }

    private async Task<IActionResult> DownloadCore(
        long id,
        bool studentOnly,
        CancellationToken ct)
    {
        if (id <= 0)
            return BadRequest(new { success = false, message = "Resource ID must be positive." });

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var isStudent = CollegeDataScope.HasRole(HttpContext, "STUDENT");

        if (studentOnly && !isStudent)
            return Forbid();

        await using var db = Connection();
        await db.OpenAsync(ct);

        var row = await db.QuerySingleOrDefaultAsync<DownloadRow>(
            new CommandDefinition(
                """
                SELECT
                    r.stored_file_path AS StoredPath,
                    r.original_file_name AS FileName,
                    r.file_content_type AS ContentType,
                    r.visibility,
                    r.company_id AS CompanyId
                FROM placement_training_resources r
                WHERE r.resource_id=@Id
                  AND r.college_id=@CollegeId
                  AND r.deleted_at IS NULL
                  AND (@Student=0 OR r.resource_status='PUBLISHED')
                """,
                new
                {
                    Id = id,
                    CollegeId = collegeId,
                    Student = isStudent ? 1 : 0
                },
                cancellationToken: ct));

        if (row == null ||
            (isStudent && !await CanStudentAccess(
                db, row, collegeId, CollegeDataScope.Actor(HttpContext), ct)))
        {
            return NotFound(new
            {
                success = false,
                message = "Resource not found or not available to your account."
            });
        }

        if (string.IsNullOrWhiteSpace(row.StoredPath) ||
            !TenantUploadsHelper.IsPathOwnedByCollege(
                environment.ContentRootPath,
                collegeId,
                Path.Combine(environment.ContentRootPath, row.StoredPath)))
        {
            return NotFound(new
            {
                success = false,
                message = "The resource file is unavailable."
            });
        }

        var fullPath = Path.GetFullPath(
            Path.Combine(environment.ContentRootPath, row.StoredPath));

        if (!System.IO.File.Exists(fullPath))
        {
            return NotFound(new
            {
                success = false,
                message = "The resource file is unavailable."
            });
        }

        Response.Headers["X-Content-Type-Options"] = "nosniff";

        return PhysicalFile(
            fullPath,
            "application/octet-stream",
            Path.GetFileName(row.FileName ?? "resource"));
    }

    private async Task<bool> CanStudentAccess(
        MySqlConnection db,
        DownloadRow resource,
        long collegeId,
        long userId,
        CancellationToken ct)
    {
        var studentId = await FindStudent(db, collegeId, userId, ct);

        if (studentId == null)
            return false;

        if (resource.Visibility == "ALL_STUDENTS")
            return true;

        var predicate = resource.Visibility == "ELIGIBLE_BRANCHES"
            ? """
                EXISTS (
                    SELECT 1
                    FROM placement_drives ad
                    JOIN placement_eligibility e
                        ON e.drive_id=ad.drive_id
                    JOIN placement_eligibility_rules rule
                        ON rule.eligibility_rule_id=e.matched_rule_id
                       AND rule.drive_id=ad.drive_id
                       AND rule.status=1
                       AND rule.deleted_at IS NULL
                    JOIN students st
                        ON st.student_id=e.student_id
                       AND st.college_id=ad.college_id
                    WHERE ad.college_id=@CollegeId
                      AND ad.company_id=@CompanyId
                      AND ad.deleted_at IS NULL
                      AND ad.drive_status NOT IN ('DRAFT','CANCELLED')
                      AND e.student_id=@StudentId
                      AND e.eligibility_status='ELIGIBLE'
                      AND e.deleted_at IS NULL
                      AND (rule.course_id IS NULL OR rule.course_id=st.course_id)
                      AND (rule.branch_id IS NULL OR rule.branch_id=st.branch_id)
                )
                """
            : """
                EXISTS (
                    SELECT 1
                    FROM placement_applications a
                    JOIN placement_drives ad
                        ON ad.drive_id=a.drive_id
                    WHERE a.student_id=@StudentId
                      AND a.deleted_at IS NULL
                      AND ad.college_id=@CollegeId
                      AND ad.company_id=@CompanyId
                      AND ad.deleted_at IS NULL
                      AND ad.drive_status NOT IN ('DRAFT','CANCELLED')
                )
                """;

        return await db.ExecuteScalarAsync<bool>(
            new CommandDefinition(
                $"SELECT {predicate}",
                new
                {
                    CollegeId = collegeId,
                    CompanyId = resource.CompanyId,
                    StudentId = studentId
                },
                cancellationToken: ct));
    }

    private async Task<(DocumentFileValidator.ValidatedFile? File, string? Error)> ValidateForm(
        PlacementTrainingResourceForm form,
        long collegeId,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(form.Title) ||
            form.Title.Trim().Length > 200)
        {
            return (null, "Title is required and must be 200 characters or fewer.");
        }

        var type = Normalize(form.Type);

        if (!ResourceTypes.Contains(type))
            return (null, "Choose a supported resource type.");

        var visibility = Normalize(form.Visibility);

        if (!Visibilities.Contains(visibility))
            return (null, "Choose a supported student visibility.");

        if (visibility != "ALL_STUDENTS" && form.DriveId is not > 0)
            return (null, "Choose a drive for eligible-branch or applied-student visibility.");

        if (form.CompanyId <= 0)
            return (null, "Choose a company.");

        if (!string.IsNullOrWhiteSpace(form.Link) &&
            (!Uri.TryCreate(form.Link.Trim(), UriKind.Absolute, out var uri) ||
             uri.Scheme is not ("http" or "https") ||
             uri.UserInfo.Length > 0))
        {
            return (null, "Enter a valid HTTP or HTTPS link.");
        }

        await using var db = Connection();
        await db.OpenAsync(ct);

        var companyExists = await db.ExecuteScalarAsync<bool>(
            new CommandDefinition(
                """
                SELECT EXISTS(
                    SELECT 1
                    FROM companies
                    WHERE company_id=@CompanyId
                      AND college_id=@CollegeId
                      AND status=1
                      AND deleted_at IS NULL
                )
                """,
                new { form.CompanyId, CollegeId = collegeId },
                cancellationToken: ct));

        if (!companyExists)
            return (null, "Choose an active company from this college.");

        if (form.DriveId is > 0)
        {
            var matchesCompany = await db.ExecuteScalarAsync<bool>(
                new CommandDefinition(
                    """
                    SELECT EXISTS(
                        SELECT 1
                        FROM placement_drives
                        WHERE drive_id=@DriveId
                          AND company_id=@CompanyId
                          AND college_id=@CollegeId
                          AND deleted_at IS NULL
                    )
                    """,
                    new
                    {
                        DriveId = form.DriveId,
                        form.CompanyId,
                        CollegeId = collegeId
                    },
                    cancellationToken: ct));

            if (!matchesCompany)
                return (null, "Choose a drive belonging to the selected company.");
        }

        if (form.File == null && string.IsNullOrWhiteSpace(form.Link))
            return (null, "Add a file or a link.");

        if (form.File == null)
            return (null, null);

        try
        {
            return (await DocumentFileValidator.ValidateAsync(form.File, ct), null);
        }
        catch (DocumentApiException ex)
        {
            return (null, ex.Message);
        }
    }

    private async Task<string> StoreFile(
        long collegeId,
        DocumentFileValidator.ValidatedFile file,
        CancellationToken ct)
    {
        var directory = TenantUploadsHelper.GetCollegeUploadDirectory(
            environment.ContentRootPath,
            collegeId,
            "placement-training-resources");

        var fileName = Guid.NewGuid().ToString("N") + file.Extension;

        await System.IO.File.WriteAllBytesAsync(
            Path.Combine(directory, fileName),
            file.Bytes,
            ct);

        return Path.Combine(
            "Uploads",
            $"college_{collegeId}",
            "placement-training-resources",
            fileName);
    }

    private void DeleteStoredFile(long collegeId, string? relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath))
            return;

        try
        {
            var candidate = Path.Combine(
                environment.ContentRootPath,
                relativePath);

            if (TenantUploadsHelper.IsPathOwnedByCollege(
                    environment.ContentRootPath,
                    collegeId,
                    candidate) &&
                System.IO.File.Exists(candidate))
            {
                System.IO.File.Delete(candidate);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "Placement resource file cleanup failed for college {CollegeId}.",
                collegeId);
        }
    }

    private static async Task<long?> FindStudent(
        MySqlConnection db,
        long collegeId,
        long userId,
        CancellationToken ct) =>
        await db.ExecuteScalarAsync<long?>(
            new CommandDefinition(
                """
                SELECT student_id
                FROM students
                WHERE user_id=@UserId
                  AND college_id=@CollegeId
                  AND status=1
                  AND deleted_at IS NULL
                ORDER BY student_id DESC
                LIMIT 1
                """,
                new { UserId = userId, CollegeId = collegeId },
                cancellationToken: ct));

    private async Task<PlacementTrainingResourceDto?> GetManagerResource(
        MySqlConnection db,
        long collegeId,
        long id,
        CancellationToken ct) =>
        await db.QuerySingleOrDefaultAsync<PlacementTrainingResourceDto>(
            new CommandDefinition(
                SelectSql + """
                    WHERE r.resource_id=@Id
                      AND r.college_id=@CollegeId
                      AND r.deleted_at IS NULL
                    """,
                new { Id = id, CollegeId = collegeId },
                cancellationToken: ct));

    private static string SelectSql => """
        SELECT
            r.resource_id AS ResourceId,
            r.company_id AS CompanyId,
            co.company_name AS CompanyName,
            r.drive_id AS DriveId,
            d.drive_name AS DriveName,
            r.title AS Title,
            r.job_role AS JobRole,
            r.resource_type AS Type,
            r.description AS Description,
            r.visibility AS Visibility,
            r.external_url AS Link,
            r.original_file_name AS FileName,
            r.file_size AS FileSize,
            r.resource_status AS Status,
            r.created_at AS CreatedAt,
            r.updated_at AS UpdatedAt
        FROM placement_training_resources r
        JOIN companies co
            ON co.company_id=r.company_id
           AND co.college_id=r.college_id
        LEFT JOIN placement_drives d
            ON d.drive_id=r.drive_id
           AND d.college_id=r.college_id
        """ + "\n";

    private static string Normalize(string? value) =>
        (value ?? "")
            .Trim()
            .ToUpperInvariant()
            .Replace(' ', '_')
            .Replace('-', '_');

    private static string? NormalizeFilter(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : Normalize(value);

    private static string? Clean(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private async Task NotifyResourcePublished(
        MySqlConnection db,
        System.Data.Common.DbTransaction transaction,
        long collegeId,
        long actor,
        StatusRow resource,
        CancellationToken ct)
    {
        var recipientSql = resource.Visibility switch
        {
            "ALL_STUDENTS" => """
                SELECT student_id
                FROM students
                WHERE college_id=@CollegeId
                  AND status=1
                  AND deleted_at IS NULL
                """,

            "ELIGIBLE_BRANCHES" => """
                SELECT DISTINCT e.student_id
                FROM placement_eligibility e
                JOIN placement_eligibility_rules rule
                    ON rule.eligibility_rule_id=e.matched_rule_id
                   AND rule.drive_id=e.drive_id
                   AND rule.status=1
                   AND rule.deleted_at IS NULL
                JOIN students st
                    ON st.student_id=e.student_id
                   AND st.college_id=@CollegeId
                WHERE e.drive_id=@DriveId
                  AND e.eligibility_status='ELIGIBLE'
                  AND e.deleted_at IS NULL
                  AND (rule.course_id IS NULL OR rule.course_id=st.course_id)
                  AND (rule.branch_id IS NULL OR rule.branch_id=st.branch_id)
                """,

            _ => """
                SELECT DISTINCT student_id
                FROM placement_applications
                WHERE drive_id=@DriveId
                  AND deleted_at IS NULL
                """
        };

        await db.ExecuteAsync(
            new CommandDefinition(
                $"""
                INSERT INTO student_module_notifications
                    (college_id,student_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
                SELECT
                    @CollegeId,
                    recipient.student_id,
                    'placements',
                    @Title,
                    @Message,
                    '/student-portal/placement-training-resources?tab=materials',
                    'placement_resource',
                    @ResourceId,
                    @Actor
                FROM ({recipientSql}) recipient
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM student_module_notifications n
                    WHERE n.college_id=@CollegeId
                      AND n.student_id=recipient.student_id
                      AND n.module_key='placements'
                      AND n.entity_type='placement_resource'
                      AND n.entity_id=@ResourceId
                )
                """,
                new
                {
                    CollegeId = collegeId,
                    DriveId = resource.DriveId,
                    Title = "New placement resource",
                    Message = $"{resource.Title} is available from {resource.ResourceType.Replace('_', ' ').ToLowerInvariant()}.",
                    ResourceId = resource.ResourceId,
                    Actor = actor
                },
                transaction,
                cancellationToken: ct));
    }

    private sealed class StoredResource
    {
        public long ResourceId { get; set; }
        public string? StoredPath { get; set; }
        public string? FileName { get; set; }
        public string? ContentType { get; set; }
        public long? FileSize { get; set; }
    }

    private sealed class StatusRow
    {
        public long ResourceId { get; set; }
        public long CompanyId { get; set; }
        public long? DriveId { get; set; }
        public string Title { get; set; } = "";
        public string ResourceType { get; set; } = "";
        public string Visibility { get; set; } = "";
        public string? StoredPath { get; set; }
        public string? Link { get; set; }
    }

    private sealed class DownloadRow
    {
        public string? StoredPath { get; set; }
        public string? FileName { get; set; }
        public string? ContentType { get; set; }
        public string Visibility { get; set; } = "";
        public long CompanyId { get; set; }
    }

    private sealed class DeleteRow
    {
        public long ResourceId { get; set; }
        public string? StoredPath { get; set; }
    }

    private sealed class DriveRow
    {
        public long CompanyId { get; set; }
        public string JobTitle { get; set; } = "";
    }
}
