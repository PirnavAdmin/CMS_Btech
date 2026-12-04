using System.Globalization;
using BTech.Middleware;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Announcements;

/// <summary>
/// MySQL persistence for college-scoped announcements, holidays, and per-user read tracking.
/// Self-initializes its tables on first use without modifying Program.cs or EF migrations.
/// </summary>
internal sealed class AnnouncementStore
{
    private readonly string _connectionString;
    private static readonly SemaphoreSlim SchemaGate = new(1, 1);
    private static volatile bool _schemaReady;

    private static readonly Dictionary<string, string> CategoryMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["holiday"] = "Holiday",
        ["academic"] = "Academic",
        ["events"] = "Events",
        ["event"] = "Events",
        ["important"] = "Important",
        ["examination"] = "Examination",
        ["exam"] = "Examination",
        ["general"] = "General",
    };

    private static readonly Dictionary<string, string> PriorityMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["high"] = "High",
        ["urgent"] = "High",
        ["medium"] = "Medium",
        ["normal"] = "Medium",
        ["low"] = "Low",
    };

    private static readonly Dictionary<string, string> AudienceMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["all"] = "ALL",
        ["everyone"] = "ALL",
        ["campus"] = "ALL",
        ["student"] = "STUDENTS",
        ["students"] = "STUDENTS",
        ["faculty"] = "FACULTY",
        ["teacher"] = "FACULTY",
        ["teachers"] = "FACULTY",
        ["staff"] = "STAFF",
        ["non_teaching"] = "STAFF",
        ["non-teaching"] = "STAFF",
        ["nonteaching"] = "STAFF",
    };

    private static readonly Dictionary<string, string> StatusMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["draft"] = "DRAFT",
        ["scheduled"] = "SCHEDULED",
        ["active"] = "ACTIVE",
        ["published"] = "ACTIVE",
        ["archived"] = "ARCHIVED",
        ["inactive"] = "ARCHIVED",
        ["cancelled"] = "ARCHIVED",
    };

    public AnnouncementStore(IConfiguration configuration) =>
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("DefaultConnection is required.");

    private static void Require(bool condition, string message, string code = "INVALID_ANNOUNCEMENT", int status = 400)
    {
        if (!condition) throw new AnnouncementApiException(status, code, message);
    }

    private async Task<MySqlConnection> OpenAsync(CancellationToken ct)
    {
        var db = new MySqlConnection(_connectionString);
        await db.OpenAsync(ct);
        await EnsureSchemaAsync(db, ct);
        return db;
    }

    private static async Task EnsureSchemaAsync(MySqlConnection db, CancellationToken ct)
    {
        if (_schemaReady) return;
        await SchemaGate.WaitAsync(ct);
        try
        {
            if (_schemaReady) return;
            await db.ExecuteAsync(new CommandDefinition("""
                CREATE TABLE IF NOT EXISTS college_announcements (
                    announcement_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    academic_year_id BIGINT NULL,
                    title VARCHAR(220) NOT NULL,
                    description TEXT NOT NULL,
                    category VARCHAR(40) NOT NULL DEFAULT 'General',
                    priority VARCHAR(20) NOT NULL DEFAULT 'Medium',
                    is_important TINYINT(1) NOT NULL DEFAULT 0,
                    is_holiday TINYINT(1) NOT NULL DEFAULT 0,
                    holiday_date DATE NULL,
                    holiday_end_date DATE NULL,
                    target_audience VARCHAR(30) NOT NULL DEFAULT 'ALL',
                    course_id BIGINT NULL,
                    branch_id BIGINT NULL,
                    semester_id BIGINT NULL,
                    department_id BIGINT NULL,
                    reference_no VARCHAR(80) NULL,
                    published_on DATETIME NOT NULL,
                    valid_till DATETIME NULL,
                    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
                    published_by BIGINT NOT NULL,
                    published_by_name VARCHAR(160) NOT NULL,
                    created_by BIGINT NOT NULL,
                    updated_by BIGINT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    deleted_at DATETIME NULL,
                    INDEX idx_ca_college_status_pub (college_id, deleted_at, status, published_on),
                    INDEX idx_ca_college_audience (college_id, target_audience, deleted_at),
                    INDEX idx_ca_holiday_date (college_id, is_holiday, holiday_date)
                );

                CREATE TABLE IF NOT EXISTS college_announcement_reads (
                    read_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    announcement_id BIGINT NOT NULL,
                    user_id BIGINT NOT NULL,
                    college_id BIGINT NOT NULL,
                    read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY uq_car_announcement_user (announcement_id, user_id),
                    INDEX idx_car_user_college (user_id, college_id)
                );

                CREATE TABLE IF NOT EXISTS college_announcement_attachments (
                    attachment_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    announcement_id BIGINT NOT NULL,
                    college_id BIGINT NOT NULL,
                    attachment_kind VARCHAR(40) NOT NULL DEFAULT 'EXAM_SCHEDULE',
                    original_file_name VARCHAR(255) NOT NULL,
                    stored_file_name VARCHAR(80) NOT NULL,
                    content_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
                    file_size_bytes BIGINT NOT NULL,
                    sha256_hash CHAR(64) NOT NULL,
                    uploaded_by BIGINT NOT NULL,
                    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    deleted_at DATETIME NULL,
                    deleted_by BIGINT NULL,
                    INDEX idx_caa_announcement (announcement_id, deleted_at),
                    INDEX idx_caa_college_announcement (college_id, announcement_id, deleted_at)
                );

                CREATE TABLE IF NOT EXISTS college_announcement_sequences (
                    college_id BIGINT NOT NULL,
                    category_code VARCHAR(16) NOT NULL,
                    academic_year_code VARCHAR(24) NOT NULL,
                    last_seq INT NOT NULL DEFAULT 0,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (college_id, category_code, academic_year_code)
                );
                """, cancellationToken: ct));
            _schemaReady = true;
        }
        finally
        {
            SchemaGate.Release();
        }
    }

    public async Task<object> ListPortalAsync(
        HttpContext http,
        long collegeId,
        long userId,
        string? search,
        string? category,
        string? priority,
        string? status,
        string? audience,
        int page,
        int pageSize,
        CancellationToken ct)
    {
        Require(page is >= 1 and <= 10000 && pageSize is >= 1 and <= 200, "page must be 1..10000 and pageSize must be 1..200.");
        await using var db = await OpenAsync(ct);

        var scope = await ResolveViewerScopeAsync(http, db, collegeId, userId, ct);
        var now = DateTime.Now;
        var cleanCategory = string.IsNullOrWhiteSpace(category) ? null : NormalizeCategory(category);
        var cleanPriority = string.IsNullOrWhiteSpace(priority) ? null : NormalizePriority(priority);
        var cleanAudience = string.IsNullOrWhiteSpace(audience) ? null : NormalizeAudience(audience);
        var cleanSearch = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim()}%";

        var rows = (await db.QueryAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("""
                WHERE a.college_id = @CollegeId
                  AND a.deleted_at IS NULL
                  AND a.status IN ('ACTIVE', 'SCHEDULED')
                  AND a.published_on <= @Now
                  AND (@Category IS NULL OR a.category = @Category)
                  AND (@Priority IS NULL OR a.priority = @Priority)
                  AND (@AudienceFilter IS NULL OR a.target_audience = @AudienceFilter)
                  AND (@Search IS NULL OR a.title LIKE @Search OR a.description LIKE @Search OR a.reference_no LIKE @Search)
                """),
            new
            {
                CollegeId = collegeId,
                UserId = userId,
                Now = now,
                Category = cleanCategory,
                Priority = cleanPriority,
                AudienceFilter = cleanAudience,
                Search = cleanSearch,
            }, cancellationToken: ct))).AsList();

        var visibleRows = rows.Where(row => MatchesViewer(row, scope)).ToList();
        var attachmentsByAnnouncement = await LoadAttachmentsByAnnouncementAsync(
            db, collegeId, visibleRows.Select(r => r.AnnouncementId).ToList(), ct);

        var filtered = visibleRows
            .Select(row => ToDto(row, now, attachmentsByAnnouncement.GetValueOrDefault(row.AnnouncementId)))
            .Where(item => string.IsNullOrWhiteSpace(status) ||
                string.Equals(Convert.ToString(((IDictionary<string, object?>)item)["status"]), status.Trim(), StringComparison.OrdinalIgnoreCase))
            .ToList();

        return new
        {
            total = filtered.Count,
            page,
            pageSize,
            items = filtered.Skip((page - 1) * pageSize).Take(pageSize).ToArray()
        };
    }

    public async Task<object> GetPortalAsync(HttpContext http, long collegeId, long userId, long id, CancellationToken ct)
    {
        Require(id > 0, "Announcement ID must be positive.");
        await using var db = await OpenAsync(ct);
        var scope = await ResolveViewerScopeAsync(http, db, collegeId, userId, ct);
        var now = DateTime.Now;

        var row = await db.QuerySingleOrDefaultAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = id, CollegeId = collegeId, UserId = userId }, cancellationToken: ct));

        Require(row is not null, "Announcement not found.", "ANNOUNCEMENT_NOT_FOUND", 404);
        var isVisibleToViewer = scope.IsLeadership ||
            (row!.Status is "ACTIVE" or "SCHEDULED" && row.PublishedOn <= now && MatchesViewer(row, scope));
        Require(isVisibleToViewer, "Announcement not found.", "ANNOUNCEMENT_NOT_FOUND", 404);

        var attachmentsByAnnouncement = await LoadAttachmentsByAnnouncementAsync(db, collegeId, [row!.AnnouncementId], ct);
        return ToDto(row!, now, attachmentsByAnnouncement.GetValueOrDefault(row.AnnouncementId));
    }

    public async Task<object> ListManageAsync(
        long collegeId,
        long userId,
        long? academicYearId,
        string? search,
        string? category,
        string? audience,
        string? status,
        DateTime? from,
        DateTime? to,
        int page,
        int pageSize,
        CancellationToken ct)
    {
        Require(page is >= 1 and <= 10000 && pageSize is >= 1 and <= 200, "page must be 1..10000 and pageSize must be 1..200.");
        await using var db = await OpenAsync(ct);
        var now = DateTime.Now;

        var rows = (await db.QueryAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("""
                WHERE a.college_id = @CollegeId
                  AND a.deleted_at IS NULL
                  AND (@AcademicYearId IS NULL OR a.academic_year_id IS NULL OR a.academic_year_id = @AcademicYearId)
                  AND (@Category IS NULL OR a.category = @Category)
                  AND (@Audience IS NULL OR a.target_audience = @Audience)
                  AND (@Search IS NULL OR a.title LIKE @Search OR a.description LIKE @Search OR a.reference_no LIKE @Search)
                  AND (@From IS NULL OR DATE(COALESCE(a.holiday_date, a.published_on)) >= DATE(@From))
                  AND (@To IS NULL OR DATE(COALESCE(a.holiday_date, a.published_on)) <= DATE(@To))
                """),
            new
            {
                CollegeId = collegeId,
                UserId = userId,
                AcademicYearId = academicYearId,
                Category = string.IsNullOrWhiteSpace(category) ? null : NormalizeCategory(category),
                Audience = string.IsNullOrWhiteSpace(audience) ? null : NormalizeAudience(audience),
                Search = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim()}%",
                From = from,
                To = to,
            }, cancellationToken: ct))).AsList();

        var attachmentsByAnnouncement = await LoadAttachmentsByAnnouncementAsync(
            db, collegeId, rows.Select(r => r.AnnouncementId).ToList(), ct);

        var items = rows
            .Select(row => ToDto(row, now, attachmentsByAnnouncement.GetValueOrDefault(row.AnnouncementId)))
            .Where(item => string.IsNullOrWhiteSpace(status) ||
                string.Equals(Convert.ToString(((IDictionary<string, object?>)item)["status"]), status.Trim(), StringComparison.OrdinalIgnoreCase) ||
                string.Equals(Convert.ToString(((IDictionary<string, object?>)item)["rawStatus"]), status.Trim(), StringComparison.OrdinalIgnoreCase))
            .ToList();

        return new
        {
            total = items.Count,
            page,
            pageSize,
            items = items.Skip((page - 1) * pageSize).Take(pageSize).ToArray()
        };
    }

    public async Task<object> PreviewReferenceNoAsync(
        long collegeId,
        long? academicYearId,
        string? category,
        DateTime? publishedOn,
        CancellationToken ct)
    {
        var normalizedCategory = NormalizeCategory(category);
        var effectiveDate = publishedOn ?? DateTime.Now;
        await using var db = await OpenAsync(ct);

        var (collegeCode, categoryCode, academicYearCode) = await ResolveCircularPartsAsync(
            db, null, collegeId, academicYearId, normalizedCategory, effectiveDate, ct);

        var prefix = $"{collegeCode}/{categoryCode}/{academicYearCode}";
        var seqFromTable = await db.ExecuteScalarAsync<int?>(new CommandDefinition("""
            SELECT last_seq
            FROM college_announcement_sequences
            WHERE college_id = @CollegeId
              AND category_code = @CategoryCode
              AND academic_year_code = @AcademicYearCode
            LIMIT 1
            """, new { CollegeId = collegeId, CategoryCode = categoryCode, AcademicYearCode = academicYearCode }, cancellationToken: ct));

        var maxExisting = await GetMaxExistingSequenceAsync(db, null, collegeId, prefix, ct);
        var nextSeq = Math.Max(seqFromTable ?? 0, maxExisting) + 1;
        return new
        {
            referenceNo = AnnouncementCircularNumber.Format(collegeCode, categoryCode, academicYearCode, nextSeq),
            collegeCode,
            categoryCode,
            academicYearCode,
            nextSequence = nextSeq,
            isPreview = true,
        };
    }

    public async Task<object> SaveAsync(
        long collegeId,
        long actorUserId,
        long? id,
        SaveAnnouncementRequest req,
        IFormFile? attachmentFile,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var title = req.Title?.Trim() ?? string.Empty;
        Require(title.Length is >= 2 and <= 220, "Title must be between 2 and 220 characters.");

        var description = (req.Description ?? req.Message ?? string.Empty).Trim();
        Require(description.Length >= 2, "Description / message is required.");
        Require(description.Length <= 16000, "Description must not exceed 16000 characters.");

        var category = NormalizeCategory(req.Category);
        var priority = NormalizePriority(req.Priority);
        var audience = NormalizeAudience(req.TargetAudience);
        var storedStatus = NormalizeStatus(req.Status);
        var isHoliday = req.IsHoliday || string.Equals(category, "Holiday", StringComparison.OrdinalIgnoreCase);
        var isImportant = req.IsImportant || string.Equals(category, "Important", StringComparison.OrdinalIgnoreCase) ||
                          string.Equals(priority, "High", StringComparison.OrdinalIgnoreCase);

        if (audience != "STUDENTS")
        {
            Require(!req.CourseId.HasValue && !req.BranchId.HasValue && !req.SemesterId.HasValue,
                "Course, Branch and Semester filters apply only when Target Audience is Students.");
        }

        var publishedOn = req.PublishedOn ?? DateTime.Now;
        if (storedStatus == "ACTIVE" && publishedOn > DateTime.Now.AddMinutes(5))
            storedStatus = "SCHEDULED";

        if (req.ValidTill.HasValue)
            Require(req.ValidTill.Value >= publishedOn, "Valid Till must be on or after Publish Date & Time.");

        var holidayDate = isHoliday ? (req.HolidayDate?.Date ?? publishedOn.Date) : req.HolidayDate?.Date;
        var holidayEndDate = req.HolidayEndDate?.Date;
        if (holidayDate.HasValue && holidayEndDate.HasValue)
            Require(holidayEndDate.Value >= holidayDate.Value, "Holiday End Date must be on or after Holiday Date.");

        AnnouncementFiles.ValidatedPdf? validatedPdf = null;
        if (attachmentFile is not null)
            validatedPdf = await AnnouncementFiles.ValidatePdfAsync(attachmentFile, ct);

        await using var db = await OpenAsync(ct);
        await ValidateAcademicReferencesAsync(db, collegeId, req, ct);

        var publisherName = await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
            "SELECT full_name FROM users WHERE user_id = @ActorUserId AND deleted_at IS NULL LIMIT 1",
            new { ActorUserId = actorUserId }, cancellationToken: ct)) ?? "College Administration";

        long targetId;
        string? newStoredFileName = null;
        var oldStoredFilesToDelete = new List<string>();

        await using var tx = await db.BeginTransactionAsync(ct);
        try
        {
            if (id.HasValue)
            {
                Require(id.Value > 0, "Invalid announcement ID.");
                var existing = await db.QuerySingleOrDefaultAsync<(long AnnouncementId, string? ReferenceNo)?>(new CommandDefinition("""
                    SELECT announcement_id AS AnnouncementId, reference_no AS ReferenceNo
                    FROM college_announcements
                    WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                    FOR UPDATE
                    """, new { Id = id.Value, CollegeId = collegeId }, transaction: tx, cancellationToken: ct));

                Require(existing is not null, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);

                var existingAttachments = (await db.QueryAsync<(long AttachmentId, string StoredFileName)>(new CommandDefinition("""
                    SELECT attachment_id AS AttachmentId, stored_file_name AS StoredFileName
                    FROM college_announcement_attachments
                    WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                    """, new { Id = id.Value, CollegeId = collegeId }, transaction: tx, cancellationToken: ct))).AsList();

                var willHaveAttachment = validatedPdf is not null || (existingAttachments.Count > 0 && !req.RemoveAttachment);
                if (string.Equals(category, "Examination", StringComparison.OrdinalIgnoreCase) && storedStatus != "DRAFT")
                {
                    Require(willHaveAttachment,
                        "Examination Schedule PDF is required before publishing an Examination announcement.",
                        "EXAM_PDF_REQUIRED", 400);
                }

                // Preserve existing circular / reference number on edit; never regenerate or overwrite it.
                await db.ExecuteAsync(new CommandDefinition("""
                    UPDATE college_announcements
                    SET academic_year_id = @AcademicYearId,
                        title = @Title,
                        description = @Description,
                        category = @Category,
                        priority = @Priority,
                        is_important = @IsImportant,
                        is_holiday = @IsHoliday,
                        holiday_date = @HolidayDate,
                        holiday_end_date = @HolidayEndDate,
                        target_audience = @Audience,
                        course_id = @CourseId,
                        branch_id = @BranchId,
                        semester_id = @SemesterId,
                        department_id = @DepartmentId,
                        published_on = @PublishedOn,
                        valid_till = @ValidTill,
                        status = @Status,
                        updated_by = @ActorUserId
                    WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                    """, new
                {
                    Id = id.Value,
                    CollegeId = collegeId,
                    req.AcademicYearId,
                    Title = title,
                    Description = description,
                    Category = category,
                    Priority = priority,
                    IsImportant = isImportant ? 1 : 0,
                    IsHoliday = isHoliday ? 1 : 0,
                    HolidayDate = holidayDate,
                    HolidayEndDate = holidayEndDate,
                    Audience = audience,
                    req.CourseId,
                    req.BranchId,
                    req.SemesterId,
                    req.DepartmentId,
                    PublishedOn = publishedOn,
                    req.ValidTill,
                    Status = storedStatus,
                    ActorUserId = actorUserId
                }, transaction: tx, cancellationToken: ct));

                if ((validatedPdf is not null || req.RemoveAttachment) && existingAttachments.Count > 0)
                {
                    await db.ExecuteAsync(new CommandDefinition("""
                        UPDATE college_announcement_attachments
                        SET deleted_at = CURRENT_TIMESTAMP, deleted_by = @ActorUserId
                        WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                        """, new { Id = id.Value, CollegeId = collegeId, ActorUserId = actorUserId }, transaction: tx, cancellationToken: ct));
                    oldStoredFilesToDelete.AddRange(existingAttachments.Select(a => a.StoredFileName));
                }

                targetId = id.Value;
            }
            else
            {
                if (string.Equals(category, "Examination", StringComparison.OrdinalIgnoreCase) && storedStatus != "DRAFT")
                {
                    Require(validatedPdf is not null,
                        "Examination Schedule PDF is required before publishing an Examination announcement.",
                        "EXAM_PDF_REQUIRED", 400);
                }

                var (collegeCode, categoryCode, academicYearCode) = await ResolveCircularPartsAsync(
                    db, tx, collegeId, req.AcademicYearId, category, publishedOn, ct);
                var generatedRefNo = await GenerateNextReferenceNoAsync(
                    db, tx, collegeId, collegeCode, categoryCode, academicYearCode, ct);

                targetId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                    INSERT INTO college_announcements (
                        college_id, academic_year_id, title, description, category, priority,
                        is_important, is_holiday, holiday_date, holiday_end_date,
                        target_audience, course_id, branch_id, semester_id, department_id,
                        reference_no, published_on, valid_till, status,
                        published_by, published_by_name, created_by
                    ) VALUES (
                        @CollegeId, @AcademicYearId, @Title, @Description, @Category, @Priority,
                        @IsImportant, @IsHoliday, @HolidayDate, @HolidayEndDate,
                        @Audience, @CourseId, @BranchId, @SemesterId, @DepartmentId,
                        @ReferenceNo, @PublishedOn, @ValidTill, @Status,
                        @ActorUserId, @PublisherName, @ActorUserId
                    );
                    SELECT LAST_INSERT_ID();
                    """, new
                {
                    CollegeId = collegeId,
                    req.AcademicYearId,
                    Title = title,
                    Description = description,
                    Category = category,
                    Priority = priority,
                    IsImportant = isImportant ? 1 : 0,
                    IsHoliday = isHoliday ? 1 : 0,
                    HolidayDate = holidayDate,
                    HolidayEndDate = holidayEndDate,
                    Audience = audience,
                    req.CourseId,
                    req.BranchId,
                    req.SemesterId,
                    req.DepartmentId,
                    ReferenceNo = generatedRefNo,
                    PublishedOn = publishedOn,
                    req.ValidTill,
                    Status = storedStatus,
                    ActorUserId = actorUserId,
                    PublisherName = publisherName,
                }, transaction: tx, cancellationToken: ct));
            }

            if (validatedPdf is not null)
            {
                newStoredFileName = await AnnouncementFiles.SaveAsync(env, validatedPdf.Bytes, ct);
                var attachmentKind = string.Equals(category, "Examination", StringComparison.OrdinalIgnoreCase)
                    ? "EXAM_SCHEDULE"
                    : "GENERAL";
                await db.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO college_announcement_attachments (
                        announcement_id, college_id, attachment_kind,
                        original_file_name, stored_file_name, content_type,
                        file_size_bytes, sha256_hash, uploaded_by
                    ) VALUES (
                        @AnnouncementId, @CollegeId, @AttachmentKind,
                        @OriginalFileName, @StoredFileName, @ContentType,
                        @FileSizeBytes, @Sha256Hash, @UploadedBy
                    );
                    """, new
                {
                    AnnouncementId = targetId,
                    CollegeId = collegeId,
                    AttachmentKind = attachmentKind,
                    OriginalFileName = validatedPdf.OriginalName,
                    StoredFileName = newStoredFileName,
                    ContentType = validatedPdf.MimeType,
                    FileSizeBytes = validatedPdf.Bytes.LongLength,
                    Sha256Hash = validatedPdf.Sha256Hex,
                    UploadedBy = actorUserId,
                }, transaction: tx, cancellationToken: ct));
            }

            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(CancellationToken.None);
            if (!string.IsNullOrEmpty(newStoredFileName))
                AnnouncementFiles.TryDelete(env, newStoredFileName);
            throw;
        }

        foreach (var oldFile in oldStoredFilesToDelete)
            AnnouncementFiles.TryDelete(env, oldFile);

        var saved = await db.QuerySingleAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = targetId, CollegeId = collegeId, UserId = actorUserId }, cancellationToken: ct));

        var attachmentsByAnnouncement = await LoadAttachmentsByAnnouncementAsync(db, collegeId, [targetId], ct);
        return ToDto(saved, DateTime.Now, attachmentsByAnnouncement.GetValueOrDefault(targetId));
    }

    public async Task<object> UpdateStatusAsync(long collegeId, long actorUserId, long id, string status, CancellationToken ct)
    {
        Require(id > 0, "Invalid announcement ID.");
        var normalized = NormalizeStatus(status);
        await using var db = await OpenAsync(ct);

        if (normalized is "ACTIVE" or "SCHEDULED")
        {
            var existingCategory = await db.QuerySingleOrDefaultAsync<string?>(new CommandDefinition("""
                SELECT category
                FROM college_announcements
                WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                LIMIT 1
                """, new { Id = id, CollegeId = collegeId }, cancellationToken: ct));
            Require(existingCategory is not null, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);

            if (string.Equals(existingCategory, "Examination", StringComparison.OrdinalIgnoreCase))
            {
                var hasAttachment = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                    SELECT COUNT(*)
                    FROM college_announcement_attachments
                    WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                    """, new { Id = id, CollegeId = collegeId }, cancellationToken: ct));
                Require(hasAttachment > 0,
                    "Examination Schedule PDF is required before publishing an Examination announcement.",
                    "EXAM_PDF_REQUIRED", 400);
            }
        }

        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE college_announcements
            SET status = @Status,
                published_on = CASE
                    WHEN @Status = 'ACTIVE' AND published_on > NOW() THEN NOW()
                    ELSE published_on
                END,
                updated_by = @ActorUserId
            WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
            """, new { Id = id, CollegeId = collegeId, Status = normalized, ActorUserId = actorUserId }, cancellationToken: ct));

        Require(affected == 1, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);
        var saved = await db.QuerySingleAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = id, CollegeId = collegeId, UserId = actorUserId }, cancellationToken: ct));
        var attachmentsByAnnouncement = await LoadAttachmentsByAnnouncementAsync(db, collegeId, [id], ct);
        return ToDto(saved, DateTime.Now, attachmentsByAnnouncement.GetValueOrDefault(id));
    }

    public async Task DeleteAsync(long collegeId, long actorUserId, long id, CancellationToken ct)
    {
        Require(id > 0, "Invalid announcement ID.");
        await using var db = await OpenAsync(ct);
        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE college_announcements
            SET deleted_at = CURRENT_TIMESTAMP, updated_by = @ActorUserId
            WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
            """, new { Id = id, CollegeId = collegeId, ActorUserId = actorUserId }, cancellationToken: ct));
        Require(affected == 1, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);
    }

    public async Task MarkReadAsync(HttpContext http, long collegeId, long userId, long id, CancellationToken ct)
    {
        Require(id > 0, "Invalid announcement ID.");
        await using var db = await OpenAsync(ct);
        var scope = await ResolveViewerScopeAsync(http, db, collegeId, userId, ct);
        var row = await db.QuerySingleOrDefaultAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = id, CollegeId = collegeId, UserId = userId }, cancellationToken: ct));
        Require(row is not null && (scope.IsLeadership || (row.Status is "ACTIVE" or "SCHEDULED" && row.PublishedOn <= DateTime.Now && MatchesViewer(row, scope))),
            "Announcement not found.", "ANNOUNCEMENT_NOT_FOUND", 404);

        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_announcement_reads (announcement_id, user_id, college_id)
            VALUES (@Id, @UserId, @CollegeId)
            ON DUPLICATE KEY UPDATE read_at = CURRENT_TIMESTAMP
            """, new { Id = id, UserId = userId, CollegeId = collegeId }, cancellationToken: ct));
    }

    public async Task<int> MarkAllReadAsync(HttpContext http, long collegeId, long userId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var scope = await ResolveViewerScopeAsync(http, db, collegeId, userId, ct);
        var now = DateTime.Now;
        var rows = (await db.QueryAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.college_id = @CollegeId AND a.deleted_at IS NULL AND a.status IN ('ACTIVE', 'SCHEDULED') AND a.published_on <= @Now"),
            new { CollegeId = collegeId, UserId = userId, Now = now }, cancellationToken: ct))).AsList();

        var ids = rows.Where(row => !row.IsRead && MatchesViewer(row, scope)).Select(row => row.AnnouncementId).ToList();
        foreach (var announcementId in ids)
        {
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO college_announcement_reads (announcement_id, user_id, college_id)
                VALUES (@Id, @UserId, @CollegeId)
                ON DUPLICATE KEY UPDATE read_at = CURRENT_TIMESTAMP
                """, new { Id = announcementId, UserId = userId, CollegeId = collegeId }, cancellationToken: ct));
        }
        return ids.Count;
    }

    public async Task<(string PhysicalPath, string OriginalFileName, string ContentType)> GetAttachmentForPortalAsync(
        HttpContext http,
        long collegeId,
        long userId,
        long announcementId,
        long? attachmentId,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        Require(announcementId > 0, "Invalid announcement ID.");
        await using var db = await OpenAsync(ct);
        var scope = await ResolveViewerScopeAsync(http, db, collegeId, userId, ct);
        var now = DateTime.Now;

        var row = await db.QuerySingleOrDefaultAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = announcementId, CollegeId = collegeId, UserId = userId }, cancellationToken: ct));

        Require(row is not null, "Announcement not found.", "ANNOUNCEMENT_NOT_FOUND", 404);
        var isVisibleToViewer = scope.IsLeadership ||
            (row!.Status is "ACTIVE" or "SCHEDULED" && row.PublishedOn <= now && MatchesViewer(row, scope));
        Require(isVisibleToViewer, "Announcement not found.", "ANNOUNCEMENT_NOT_FOUND", 404);

        return await ResolveAttachmentFileAsync(db, collegeId, announcementId, attachmentId, env, ct);
    }

    public async Task<(string PhysicalPath, string OriginalFileName, string ContentType)> GetAttachmentForManageAsync(
        long collegeId,
        long announcementId,
        long? attachmentId,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        Require(announcementId > 0, "Invalid announcement ID.");
        await using var db = await OpenAsync(ct);
        var exists = await db.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM college_announcements WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL",
            new { Id = announcementId, CollegeId = collegeId }, cancellationToken: ct));
        Require(exists == 1, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);

        return await ResolveAttachmentFileAsync(db, collegeId, announcementId, attachmentId, env, ct);
    }

    private static async Task<(string PhysicalPath, string OriginalFileName, string ContentType)> ResolveAttachmentFileAsync(
        MySqlConnection db,
        long collegeId,
        long announcementId,
        long? attachmentId,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var att = await db.QuerySingleOrDefaultAsync<AttachmentRow>(new CommandDefinition("""
            SELECT attachment_id AS AttachmentId,
                   announcement_id AS AnnouncementId,
                   college_id AS CollegeId,
                   attachment_kind AS AttachmentKind,
                   original_file_name AS OriginalFileName,
                   stored_file_name AS StoredFileName,
                   content_type AS ContentType,
                   file_size_bytes AS FileSizeBytes,
                   uploaded_at AS UploadedAt
            FROM college_announcement_attachments
            WHERE announcement_id = @AnnouncementId
              AND college_id = @CollegeId
              AND deleted_at IS NULL
              AND (@AttachmentId IS NULL OR attachment_id = @AttachmentId)
            ORDER BY attachment_id DESC
            LIMIT 1
            """, new { AnnouncementId = announcementId, CollegeId = collegeId, AttachmentId = attachmentId }, cancellationToken: ct));

        Require(att is not null, "Attachment not found for this announcement.", "ATTACHMENT_NOT_FOUND", 404);
        var path = AnnouncementFiles.Resolve(env, att!.StoredFileName);
        return (path, att.OriginalFileName, att.ContentType);
    }

    private static async Task<Dictionary<long, List<AttachmentRow>>> LoadAttachmentsByAnnouncementAsync(
        MySqlConnection db,
        long collegeId,
        IReadOnlyCollection<long> announcementIds,
        CancellationToken ct)
    {
        var result = new Dictionary<long, List<AttachmentRow>>();
        if (announcementIds.Count == 0) return result;

        var rows = (await db.QueryAsync<AttachmentRow>(new CommandDefinition("""
            SELECT attachment_id AS AttachmentId,
                   announcement_id AS AnnouncementId,
                   college_id AS CollegeId,
                   attachment_kind AS AttachmentKind,
                   original_file_name AS OriginalFileName,
                   stored_file_name AS StoredFileName,
                   content_type AS ContentType,
                   file_size_bytes AS FileSizeBytes,
                   uploaded_at AS UploadedAt
            FROM college_announcement_attachments
            WHERE college_id = @CollegeId
              AND announcement_id IN @AnnouncementIds
              AND deleted_at IS NULL
            ORDER BY attachment_id DESC
            """, new { CollegeId = collegeId, AnnouncementIds = announcementIds }, cancellationToken: ct))).AsList();

        foreach (var row in rows)
        {
            if (!result.TryGetValue(row.AnnouncementId, out var list))
            {
                list = [];
                result[row.AnnouncementId] = list;
            }
            list.Add(row);
        }
        return result;
    }

    private static async Task<(string CollegeCode, string CategoryCode, string AcademicYearCode)> ResolveCircularPartsAsync(
        MySqlConnection db,
        MySqlTransaction? tx,
        long collegeId,
        long? academicYearId,
        string normalizedCategory,
        DateTime fallbackDate,
        CancellationToken ct)
    {
        var rawCollegeCode = await db.QuerySingleOrDefaultAsync<string?>(new CommandDefinition("""
            SELECT college_code
            FROM colleges
            WHERE college_id = @CollegeId AND deleted_at IS NULL
            LIMIT 1
            """, new { CollegeId = collegeId }, transaction: tx, cancellationToken: ct));

        string? academicYearName = null;
        if (academicYearId.HasValue)
        {
            academicYearName = await db.QuerySingleOrDefaultAsync<string?>(new CommandDefinition("""
                SELECT academic_year_name
                FROM academicyears
                WHERE academic_year_id = @AcademicYearId AND deleted_at IS NULL
                LIMIT 1
                """, new { AcademicYearId = academicYearId.Value }, transaction: tx, cancellationToken: ct));
        }

        if (string.IsNullOrWhiteSpace(academicYearName))
        {
            academicYearName = await db.QuerySingleOrDefaultAsync<string?>(new CommandDefinition("""
                SELECT academic_year_name
                FROM academicyears
                WHERE status = 1 AND is_archived = 0 AND deleted_at IS NULL
                ORDER BY academic_year_id DESC
                LIMIT 1
                """, transaction: tx, cancellationToken: ct));
        }

        return (
            AnnouncementCircularNumber.NormalizeCollegeCode(rawCollegeCode, collegeId),
            AnnouncementCircularNumber.MapCategoryCode(normalizedCategory),
            AnnouncementCircularNumber.NormalizeAcademicYearCode(academicYearName, fallbackDate)
        );
    }

    private static async Task<int> GetMaxExistingSequenceAsync(
        MySqlConnection db,
        MySqlTransaction? tx,
        long collegeId,
        string prefix,
        CancellationToken ct)
    {
        var existingRefs = await db.QueryAsync<string>(new CommandDefinition("""
            SELECT reference_no
            FROM college_announcements
            WHERE college_id = @CollegeId
              AND reference_no LIKE @PrefixLike
            """, new { CollegeId = collegeId, PrefixLike = $"{prefix}/%" }, transaction: tx, cancellationToken: ct));

        var maxSeq = 0;
        var expectedPrefix = prefix + "/";
        foreach (var r in existingRefs)
        {
            if (string.IsNullOrWhiteSpace(r) || !r.StartsWith(expectedPrefix, StringComparison.OrdinalIgnoreCase))
                continue;
            var suffix = r[expectedPrefix.Length..];
            if (int.TryParse(suffix, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) && parsed > maxSeq)
                maxSeq = parsed;
        }
        return maxSeq;
    }

    private static async Task<string> GenerateNextReferenceNoAsync(
        MySqlConnection db,
        MySqlTransaction tx,
        long collegeId,
        string collegeCode,
        string categoryCode,
        string academicYearCode,
        CancellationToken ct)
    {
        var prefix = $"{collegeCode}/{categoryCode}/{academicYearCode}";
        var maxExisting = await GetMaxExistingSequenceAsync(db, tx, collegeId, prefix, ct);
        var seedValue = maxExisting + 1;

        // Atomic per-(college, category, academicYear) sequence increment using InnoDB row lock + LAST_INSERT_ID.
        var nextSeq = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
            INSERT INTO college_announcement_sequences (college_id, category_code, academic_year_code, last_seq)
            VALUES (@CollegeId, @CategoryCode, @AcademicYearCode, LAST_INSERT_ID(@SeedValue))
            ON DUPLICATE KEY UPDATE last_seq = LAST_INSERT_ID(GREATEST(last_seq, @MaxExisting) + 1);
            SELECT LAST_INSERT_ID();
            """, new
        {
            CollegeId = collegeId,
            CategoryCode = categoryCode,
            AcademicYearCode = academicYearCode,
            SeedValue = seedValue,
            MaxExisting = maxExisting,
        }, transaction: tx, cancellationToken: ct));

        return AnnouncementCircularNumber.Format(collegeCode, categoryCode, academicYearCode, nextSeq);
    }

    private static string BaseSelect(string whereSql) => $"""
        SELECT a.announcement_id AS AnnouncementId,
               a.college_id AS CollegeId,
               a.academic_year_id AS AcademicYearId,
               a.title AS Title,
               a.description AS Description,
               a.category AS CategoryName,
               a.priority AS PriorityName,
               a.is_important AS IsImportant,
               a.is_holiday AS IsHoliday,
               a.holiday_date AS HolidayDate,
               a.holiday_end_date AS HolidayEndDate,
               a.target_audience AS TargetAudience,
               a.course_id AS CourseId,
               c.course_name AS CourseName,
               a.branch_id AS BranchId,
               b.branch_name AS BranchName,
               a.semester_id AS SemesterId,
               sem.semester_name AS SemesterName,
               a.department_id AS DepartmentId,
               dept.department_name AS DepartmentName,
               a.reference_no AS ReferenceNo,
               a.published_on AS PublishedOn,
               a.valid_till AS ValidTill,
               a.status AS Status,
               a.published_by AS PublishedBy,
               a.published_by_name AS PublishedByName,
               a.created_at AS CreatedAt,
               a.updated_at AS UpdatedAt,
               CASE WHEN r.read_id IS NOT NULL THEN 1 ELSE 0 END AS IsRead,
               (SELECT COUNT(*) FROM college_announcement_reads rc WHERE rc.announcement_id = a.announcement_id) AS ReadCount
        FROM college_announcements a
        LEFT JOIN courses c ON c.course_id = a.course_id AND c.college_id = a.college_id AND c.deleted_at IS NULL
        LEFT JOIN branches b ON b.branch_id = a.branch_id AND b.deleted_at IS NULL
        LEFT JOIN semesters sem ON sem.semester_id = a.semester_id
        LEFT JOIN departments dept ON dept.department_id = a.department_id AND dept.college_id = a.college_id AND dept.deleted_at IS NULL
        LEFT JOIN college_announcement_reads r ON r.announcement_id = a.announcement_id AND r.user_id = @UserId
        {whereSql}
        ORDER BY a.is_important DESC, COALESCE(a.holiday_date, a.published_on) DESC, a.announcement_id DESC
        """;

    private static object ToDto(AnnouncementRow row, DateTime now, IReadOnlyList<AttachmentRow>? attachments = null)
    {
        var effectiveStatus = EffectiveStatus(row.Status, row.PublishedOn, row.ValidTill, now);
        var attachmentDtos = (attachments ?? []).Select(att => new Dictionary<string, object?>
        {
            ["attachmentId"] = att.AttachmentId,
            ["announcementId"] = att.AnnouncementId,
            ["attachmentKind"] = att.AttachmentKind,
            ["fileName"] = att.OriginalFileName,
            ["originalName"] = att.OriginalFileName,
            ["contentType"] = att.ContentType,
            ["fileType"] = "PDF",
            ["extension"] = ".pdf",
            ["fileSize"] = att.FileSizeBytes,
            ["sizeBytes"] = att.FileSizeBytes,
            ["uploadedAt"] = att.UploadedAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["viewUrl"] = $"/api/v1/announcements/{att.AnnouncementId}/attachment?attachmentId={att.AttachmentId}&disposition=inline",
            ["downloadUrl"] = $"/api/v1/announcements/{att.AnnouncementId}/attachment?attachmentId={att.AttachmentId}&disposition=attachment",
        }).ToArray();

        return new Dictionary<string, object?>
        {
            ["announcementId"] = row.AnnouncementId,
            ["id"] = row.AnnouncementId,
            ["collegeId"] = row.CollegeId,
            ["academicYearId"] = row.AcademicYearId,
            ["title"] = row.Title,
            ["description"] = row.Description,
            ["message"] = row.Description,
            ["categoryName"] = row.CategoryName,
            ["category"] = row.CategoryName,
            ["priorityName"] = row.PriorityName,
            ["priority"] = row.PriorityName,
            ["isImportant"] = row.IsImportant,
            ["isHoliday"] = row.IsHoliday,
            ["holidayDate"] = row.HolidayDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ["holidayEndDate"] = row.HolidayEndDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ["targetAudience"] = row.TargetAudience,
            ["audienceLabel"] = FormatAudience(row),
            ["courseId"] = row.CourseId,
            ["courseName"] = row.CourseName,
            ["branchId"] = row.BranchId,
            ["branchName"] = row.BranchName,
            ["semesterId"] = row.SemesterId,
            ["semesterName"] = row.SemesterName,
            ["departmentId"] = row.DepartmentId,
            ["departmentName"] = row.DepartmentName,
            ["referenceNo"] = row.ReferenceNo,
            ["publishedOn"] = row.PublishedOn.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["validTill"] = row.ValidTill?.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["status"] = effectiveStatus,
            ["rawStatus"] = row.Status,
            ["publishedBy"] = row.PublishedBy,
            ["publishedByName"] = row.PublishedByName,
            ["createdAt"] = row.CreatedAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["isRead"] = row.IsRead,
            ["readCount"] = row.ReadCount,
            ["attachments"] = attachmentDtos,
            ["hasAttachment"] = attachmentDtos.Length > 0,
        };
    }

    private static string EffectiveStatus(string storedStatus, DateTime publishedOn, DateTime? validTill, DateTime now) =>
        storedStatus switch
        {
            "DRAFT" => "Draft",
            "ARCHIVED" => "Archived",
            "SCHEDULED" when publishedOn > now => "Scheduled",
            _ when validTill.HasValue && validTill.Value < now => "Expired",
            _ when publishedOn > now => "Scheduled",
            _ => "Active",
        };

    private static string FormatAudience(AnnouncementRow row) => row.TargetAudience switch
    {
        "STUDENTS" => (row.CourseName ?? row.BranchName ?? row.SemesterName) is not null
            ? $"Students ({string.Join(" · ", new[] { row.CourseName, row.BranchName, row.SemesterName }.Where(x => !string.IsNullOrWhiteSpace(x)))})"
            : "Students Only",
        "FACULTY" => row.DepartmentName is not null ? $"Faculty ({row.DepartmentName})" : "Faculty Only",
        "STAFF" => row.DepartmentName is not null ? $"Non-Teaching Staff ({row.DepartmentName})" : "Non-Teaching Staff",
        _ => "All Campus (Students, Faculty & Staff)",
    };

    private static async Task<ViewerScope> ResolveViewerScopeAsync(HttpContext http, MySqlConnection db, long collegeId, long userId, CancellationToken ct)
    {
        var roles = http.Items[ModulePermissionMiddleware.ActiveRolesItem] as HashSet<string> ?? new(StringComparer.OrdinalIgnoreCase);
        var isLeadership = CollegeDataScope.IsSuper(http) || roles.Contains("COLLEGE_ADMIN") || roles.Contains("PRINCIPAL");
        var isStudent = roles.Contains("STUDENT");
        var isFaculty = roles.Contains("FACULTY") || roles.Contains("HOD");
        var isStaff = roles.Contains("NON_TEACHING") || roles.Contains("LAB_ASSISTANT") || roles.Contains("LIBRARIAN") || roles.Contains("STAFF");

        long? courseId = null, branchId = null, semesterId = null, departmentId = null;

        if (isStudent)
        {
            var stu = await db.QuerySingleOrDefaultAsync<(long StudentId, long? CourseId, long? BranchId)?>(new CommandDefinition("""
                SELECT student_id AS StudentId, course_id AS CourseId, branch_id AS BranchId
                FROM students
                WHERE user_id = @UserId AND college_id = @CollegeId AND status = 1 AND deleted_at IS NULL
                LIMIT 1
                """, new { UserId = userId, CollegeId = collegeId }, cancellationToken: ct));

            if (stu is not null)
            {
                courseId = stu.Value.CourseId;
                branchId = stu.Value.BranchId;
                var sec = await db.QuerySingleOrDefaultAsync<(long? SemesterId, long? CourseId, long? BranchId)?>(new CommandDefinition("""
                    SELECT s.semester_id AS SemesterId, s.course_id AS CourseId, s.branch_id AS BranchId
                    FROM student_section_assignments a
                    JOIN sections s ON s.section_id = a.section_id AND s.college_id = @CollegeId AND s.deleted_at IS NULL
                    WHERE a.student_id = @StudentId AND a.status = 1 AND a.removed_at IS NULL
                    ORDER BY a.assigned_at DESC, a.student_section_assignment_id DESC
                    LIMIT 1
                    """, new { StudentId = stu.Value.StudentId, CollegeId = collegeId }, cancellationToken: ct));
                if (sec is not null)
                {
                    semesterId = sec.Value.SemesterId;
                    courseId ??= sec.Value.CourseId;
                    branchId ??= sec.Value.BranchId;
                }
            }
        }

        if (isFaculty)
        {
            departmentId = await db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition("""
                SELECT department_id
                FROM faculty
                WHERE user_id = @UserId AND college_id = @CollegeId AND status = 1 AND deleted_at IS NULL
                LIMIT 1
                """, new { UserId = userId, CollegeId = collegeId }, cancellationToken: ct));
        }

        return new ViewerScope(isLeadership, isStudent, isFaculty, isStaff, courseId, branchId, semesterId, departmentId);
    }

    private static bool MatchesViewer(AnnouncementRow row, ViewerScope scope)
    {
        if (scope.IsLeadership) return true;
        return row.TargetAudience switch
        {
            "ALL" => true,
            "STUDENTS" => scope.IsStudent &&
                (!row.CourseId.HasValue || row.CourseId == scope.CourseId) &&
                (!row.BranchId.HasValue || row.BranchId == scope.BranchId) &&
                (!row.SemesterId.HasValue || row.SemesterId == scope.SemesterId),
            "FACULTY" => scope.IsFaculty && (!row.DepartmentId.HasValue || row.DepartmentId == scope.DepartmentId),
            "STAFF" => scope.IsStaff,
            _ => false,
        };
    }

    private static async Task ValidateAcademicReferencesAsync(MySqlConnection db, long collegeId, SaveAnnouncementRequest req, CancellationToken ct)
    {
        if (req.AcademicYearId.HasValue)
        {
            var count = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM academicyears WHERE academic_year_id = @Id AND (college_id = @CollegeId OR college_id IS NULL) AND deleted_at IS NULL",
                new { Id = req.AcademicYearId.Value, CollegeId = collegeId }, cancellationToken: ct));
            Require(count == 1, "Academic year not found in the selected college.");
        }
        if (req.DepartmentId.HasValue)
        {
            var count = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM departments WHERE department_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL",
                new { Id = req.DepartmentId.Value, CollegeId = collegeId }, cancellationToken: ct));
            Require(count == 1, "Department not found in the selected college.");
        }
        if (req.CourseId.HasValue)
        {
            var count = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM courses WHERE course_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL",
                new { Id = req.CourseId.Value, CollegeId = collegeId }, cancellationToken: ct));
            Require(count == 1, "Course not found in the selected college.");
        }
        if (req.BranchId.HasValue)
        {
            var count = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM branches b JOIN courses c ON c.course_id = b.course_id WHERE b.branch_id = @Id AND c.college_id = @CollegeId AND b.deleted_at IS NULL AND c.deleted_at IS NULL",
                new { Id = req.BranchId.Value, CollegeId = collegeId }, cancellationToken: ct));
            Require(count == 1, "Branch not found in the selected college.");
        }
        if (req.SemesterId.HasValue)
        {
            var count = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM semesters s JOIN courses c ON c.course_id = s.course_id WHERE s.semester_id = @Id AND c.college_id = @CollegeId AND c.deleted_at IS NULL",
                new { Id = req.SemesterId.Value, CollegeId = collegeId }, cancellationToken: ct));
            Require(count == 1, "Semester not found in the selected college.");
        }
    }

    private static string NormalizeCategory(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "General";
        Require(CategoryMap.TryGetValue(value.Trim(), out var mapped),
            "Category must be Holiday, Academic, Events, Important, Examination, or General.");
        return mapped!;
    }

    private static string NormalizePriority(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "Medium";
        Require(PriorityMap.TryGetValue(value.Trim(), out var mapped),
            "Priority must be High, Medium, or Low.");
        return mapped!;
    }

    private static string NormalizeAudience(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "ALL";
        Require(AudienceMap.TryGetValue(value.Trim(), out var mapped),
            "Target audience must be ALL, STUDENTS, FACULTY, or STAFF.");
        return mapped!;
    }

    private static string NormalizeStatus(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "ACTIVE";
        Require(StatusMap.TryGetValue(value.Trim(), out var mapped),
            "Status must be Draft, Scheduled, Active, or Archived.");
        return mapped!;
    }

    private sealed record ViewerScope(
        bool IsLeadership,
        bool IsStudent,
        bool IsFaculty,
        bool IsStaff,
        long? CourseId,
        long? BranchId,
        long? SemesterId,
        long? DepartmentId);

    private sealed class AnnouncementRow
    {
        public long AnnouncementId { get; set; }
        public long CollegeId { get; set; }
        public long? AcademicYearId { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string CategoryName { get; set; } = "General";
        public string PriorityName { get; set; } = "Medium";
        public bool IsImportant { get; set; }
        public bool IsHoliday { get; set; }
        public DateTime? HolidayDate { get; set; }
        public DateTime? HolidayEndDate { get; set; }
        public string TargetAudience { get; set; } = "ALL";
        public long? CourseId { get; set; }
        public string? CourseName { get; set; }
        public long? BranchId { get; set; }
        public string? BranchName { get; set; }
        public long? SemesterId { get; set; }
        public string? SemesterName { get; set; }
        public long? DepartmentId { get; set; }
        public string? DepartmentName { get; set; }
        public string? ReferenceNo { get; set; }
        public DateTime PublishedOn { get; set; }
        public DateTime? ValidTill { get; set; }
        public string Status { get; set; } = "ACTIVE";
        public long PublishedBy { get; set; }
        public string PublishedByName { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public bool IsRead { get; set; }
        public int ReadCount { get; set; }
    }

    private sealed class AttachmentRow
    {
        public long AttachmentId { get; set; }
        public long AnnouncementId { get; set; }
        public long CollegeId { get; set; }
        public string AttachmentKind { get; set; } = "EXAM_SCHEDULE";
        public string OriginalFileName { get; set; } = string.Empty;
        public string StoredFileName { get; set; } = string.Empty;
        public string ContentType { get; set; } = "application/pdf";
        public long FileSizeBytes { get; set; }
        public DateTime UploadedAt { get; set; }
    }
}
