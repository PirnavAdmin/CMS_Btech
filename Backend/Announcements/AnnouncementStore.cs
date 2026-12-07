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
                    exam_schedule_id BIGINT NULL,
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
                    INDEX idx_ca_holiday_date (college_id, is_holiday, holiday_date),
                    INDEX idx_ca_exam_schedule (exam_schedule_id)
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

                CREATE TABLE IF NOT EXISTS college_announcement_sequences (
                    college_id BIGINT NOT NULL,
                    category_code VARCHAR(16) NOT NULL,
                    academic_year_code VARCHAR(24) NOT NULL,
                    last_seq INT NOT NULL DEFAULT 0,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (college_id, category_code, academic_year_code)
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
                    INDEX idx_caa_college (college_id, deleted_at)
                );
                """, cancellationToken: ct));

            var hasExamScheduleColumn = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                SELECT COUNT(*)
                FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'college_announcements'
                  AND COLUMN_NAME = 'exam_schedule_id';
                """, cancellationToken: ct));
            if (hasExamScheduleColumn == 0)
            {
                await db.ExecuteAsync(new CommandDefinition(
                    "ALTER TABLE college_announcements ADD COLUMN exam_schedule_id BIGINT NULL, ADD INDEX idx_ca_exam_schedule (exam_schedule_id);",
                    cancellationToken: ct));
            }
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

        var matchedRows = rows.Where(row => MatchesViewer(row, scope)).ToList();
        var attachments = await ReadAttachmentsMapAsync(db, collegeId, matchedRows.Select(r => r.AnnouncementId), ct);
        var filtered = matchedRows
            .Select(row => ToDto(row, now, attachments.GetValueOrDefault(row.AnnouncementId)))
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

        var attachments = await ReadAttachmentsMapAsync(db, collegeId, [row!.AnnouncementId], ct);
        return ToDto(row!, now, attachments.GetValueOrDefault(row.AnnouncementId));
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

        var attachments = await ReadAttachmentsMapAsync(db, collegeId, rows.Select(r => r.AnnouncementId), ct);
        var items = rows
            .Select(row => ToDto(row, now, attachments.GetValueOrDefault(row.AnnouncementId)))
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

    public async Task<object> SaveAsync(long collegeId, long actorUserId, long? id, SaveAnnouncementRequest req, CancellationToken ct)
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

        var refNo = string.IsNullOrWhiteSpace(req.ReferenceNo) ? null : req.ReferenceNo.Trim();
        if (refNo is not null) Require(refNo.Length <= 80, "Reference number must be 80 characters or fewer.");

        await using var db = await OpenAsync(ct);
        await ValidateAcademicReferencesAsync(db, collegeId, req, ct);

        var publisherName = await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
            "SELECT full_name FROM users WHERE user_id = @ActorUserId AND deleted_at IS NULL LIMIT 1",
            new { ActorUserId = actorUserId }, cancellationToken: ct)) ?? "College Administration";

        await using var transaction = await db.BeginTransactionAsync(ct);
        ExamReferenceContext? examContext = null;
        if (category == "Examination")
        {
            var academicYearId = req.AcademicYearId.GetValueOrDefault();
            var examScheduleId = req.ExamScheduleId.GetValueOrDefault();
            Require(academicYearId > 0, "An academic year is required for examination announcements.");
            Require(examScheduleId > 0,
                "Select an active examination schedule session.");
            examContext = await db.QuerySingleOrDefaultAsync<ExamReferenceContext>(new CommandDefinition("""
                SELECT e.academic_year_id AS AcademicYearId,
                       ay.academic_year_name AS AcademicYearName
                FROM exam_schedules es
                INNER JOIN exams e ON e.exam_id = es.exam_id
                INNER JOIN academicyears ay ON ay.academic_year_id = e.academic_year_id
                WHERE es.exam_schedule_id = @ExamScheduleId
                  AND es.status = 1 AND es.deleted_at IS NULL
                  AND e.college_id = @CollegeId
                  AND e.academic_year_id = @AcademicYearId
                  AND e.status = 1 AND e.deleted_at IS NULL
                  AND ay.deleted_at IS NULL
                FOR UPDATE;
                """, new
            {
                ExamScheduleId = examScheduleId,
                CollegeId = collegeId,
                AcademicYearId = academicYearId,
            }, transaction, cancellationToken: ct));
            Require(examContext is not null, "Selected examination schedule is not active in this college and academic year.");
        }
        else
        {
            req.ExamScheduleId = null;
        }

        long targetId;
        string? savedReferenceNo = refNo;
        if (id.HasValue)
        {
            Require(id.Value > 0, "Invalid announcement ID.");
            var existing = await db.QuerySingleOrDefaultAsync<ExistingAnnouncement>(new CommandDefinition("""
                SELECT category AS Category, reference_no AS ReferenceNo
                FROM college_announcements
                WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
                FOR UPDATE;
                """, new { Id = id.Value, CollegeId = collegeId }, transaction, cancellationToken: ct));
            Require(existing is not null, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);
            if (category == "Examination")
            {
                savedReferenceNo =
                    string.Equals(existing!.Category, "Examination", StringComparison.OrdinalIgnoreCase) &&
                    !string.IsNullOrWhiteSpace(existing.ReferenceNo)
                        ? existing.ReferenceNo
                        : await NextExamReferenceAsync(db, transaction, collegeId, examContext!, ct);
            }
            var affected = await db.ExecuteAsync(new CommandDefinition("""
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
                    reference_no = @ReferenceNo,
                    exam_schedule_id = @ExamScheduleId,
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
                ReferenceNo = savedReferenceNo,
                req.ExamScheduleId,
                PublishedOn = publishedOn,
                req.ValidTill,
                Status = storedStatus,
                ActorUserId = actorUserId
            }, transaction, cancellationToken: ct));

            Require(affected == 1, "Announcement not found in this college.", "ANNOUNCEMENT_NOT_FOUND", 404);
            targetId = id.Value;
        }
        else
        {
            if (category == "Examination")
                savedReferenceNo = await NextExamReferenceAsync(db, transaction, collegeId, examContext!, ct);

            targetId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO college_announcements (
                    college_id, academic_year_id, title, description, category, priority,
                    is_important, is_holiday, holiday_date, holiday_end_date,
                    target_audience, course_id, branch_id, semester_id, department_id,
                    reference_no, exam_schedule_id, published_on, valid_till, status,
                    published_by, published_by_name, created_by
                ) VALUES (
                    @CollegeId, @AcademicYearId, @Title, @Description, @Category, @Priority,
                    @IsImportant, @IsHoliday, @HolidayDate, @HolidayEndDate,
                    @Audience, @CourseId, @BranchId, @SemesterId, @DepartmentId,
                    @ReferenceNo, @ExamScheduleId, @PublishedOn, @ValidTill, @Status,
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
                ReferenceNo = savedReferenceNo,
                req.ExamScheduleId,
                PublishedOn = publishedOn,
                req.ValidTill,
                Status = storedStatus,
                ActorUserId = actorUserId,
                PublisherName = publisherName,
            }, transaction, cancellationToken: ct));
        }

        await transaction.CommitAsync(ct);
        var saved = await db.QuerySingleAsync<AnnouncementRow>(new CommandDefinition(
            BaseSelect("WHERE a.announcement_id = @Id AND a.college_id = @CollegeId AND a.deleted_at IS NULL"),
            new { Id = targetId, CollegeId = collegeId, UserId = actorUserId }, cancellationToken: ct));

        var attachments = await ReadAttachmentsMapAsync(db, collegeId, [saved.AnnouncementId], ct);
        return ToDto(saved, DateTime.Now, attachments.GetValueOrDefault(saved.AnnouncementId));
    }

    public async Task<object> UpdateStatusAsync(long collegeId, long actorUserId, long id, string status, CancellationToken ct)
    {
        Require(id > 0, "Invalid announcement ID.");
        var normalized = NormalizeStatus(status);
        await using var db = await OpenAsync(ct);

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
        var attachments = await ReadAttachmentsMapAsync(db, collegeId, [saved.AnnouncementId], ct);
        return ToDto(saved, DateTime.Now, attachments.GetValueOrDefault(saved.AnnouncementId));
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

    private static string BaseSelect(string whereSql) => $"""
        SELECT a.announcement_id AS AnnouncementId,
               a.college_id AS CollegeId,
               college.college_name AS CollegeName,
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
               a.exam_schedule_id AS ExamScheduleId,
               exam.exam_id AS ExamId,
               exam.exam_code AS ExamCode,
               exam.exam_name AS ExamName,
               exam_ay.academic_year_name AS ExamAcademicYearName,
               es.subject_id AS ExamSubjectId,
               exam_subject.subject_code AS ExamSubjectCode,
               exam_subject.subject_name AS ExamSubjectName,
               es.section_id AS ExamSectionId,
               exam_section.section_name AS ExamSectionName,
               es.classroom_id AS ExamClassroomId,
               exam_room.classroom_name AS ExamClassroomName,
               es.exam_date AS ExamDate,
               TIME_FORMAT(es.start_time, '%H:%i') AS ExamStartTime,
               TIME_FORMAT(es.end_time, '%H:%i') AS ExamEndTime,
               IF(es.reporting_time IS NULL, NULL, TIME_FORMAT(es.reporting_time, '%H:%i')) AS ExamReportingTime,
               es.instructions AS ExamInstructions,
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
        LEFT JOIN colleges college ON college.college_id = a.college_id
        LEFT JOIN courses c ON c.course_id = a.course_id AND c.college_id = a.college_id AND c.deleted_at IS NULL
        LEFT JOIN branches b ON b.branch_id = a.branch_id AND b.deleted_at IS NULL
        LEFT JOIN semesters sem ON sem.semester_id = a.semester_id
        LEFT JOIN departments dept ON dept.department_id = a.department_id AND dept.college_id = a.college_id AND dept.deleted_at IS NULL
        LEFT JOIN exam_schedules es ON es.exam_schedule_id = a.exam_schedule_id AND es.deleted_at IS NULL
        LEFT JOIN exams exam ON exam.exam_id = es.exam_id AND exam.deleted_at IS NULL
        LEFT JOIN academicyears exam_ay ON exam_ay.academic_year_id = exam.academic_year_id
        LEFT JOIN subjects exam_subject ON exam_subject.subject_id = es.subject_id
        LEFT JOIN sections exam_section ON exam_section.section_id = es.section_id
        LEFT JOIN classrooms exam_room ON exam_room.classroom_id = es.classroom_id
        LEFT JOIN college_announcement_reads r ON r.announcement_id = a.announcement_id AND r.user_id = @UserId
        {whereSql}
        ORDER BY a.is_important DESC, COALESCE(a.holiday_date, a.published_on) DESC, a.announcement_id DESC
        """;

    private static object ToDto(AnnouncementRow row, DateTime now, IReadOnlyList<object>? attachments = null)
    {
        var effectiveStatus = EffectiveStatus(row.Status, row.PublishedOn, row.ValidTill, now);
        return new Dictionary<string, object?>
        {
            ["announcementId"] = row.AnnouncementId,
            ["id"] = row.AnnouncementId,
            ["collegeId"] = row.CollegeId,
            ["collegeName"] = row.CollegeName,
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
            ["examScheduleId"] = row.ExamScheduleId,
            ["examSchedule"] = row.ExamScheduleId.HasValue && row.ExamName is not null
                ? new
                {
                    examId = row.ExamId,
                    examCode = row.ExamCode,
                    examName = row.ExamName,
                    academicYear = row.ExamAcademicYearName,
                    subjectId = row.ExamSubjectId,
                    subjectCode = row.ExamSubjectCode,
                    subjectName = row.ExamSubjectName,
                    sectionId = row.ExamSectionId,
                    sectionName = row.ExamSectionName,
                    classroomId = row.ExamClassroomId,
                    classroomName = row.ExamClassroomName,
                    examDate = row.ExamDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    startTime = row.ExamStartTime,
                    endTime = row.ExamEndTime,
                    reportingTime = row.ExamReportingTime,
                    instructions = row.ExamInstructions,
                }
                : null,
            ["publishedOn"] = row.PublishedOn.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["validTill"] = row.ValidTill?.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["status"] = effectiveStatus,
            ["rawStatus"] = row.Status,
            ["publishedBy"] = row.PublishedBy,
            ["publishedByName"] = row.PublishedByName,
            ["createdAt"] = row.CreatedAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            ["isRead"] = row.IsRead,
            ["readCount"] = row.ReadCount,
            ["attachments"] = attachments ?? Array.Empty<object>(),
        };
    }

    private sealed class AttachmentRow
    {
        public long AttachmentId { get; set; }
        public long AnnouncementId { get; set; }
        public long CollegeId { get; set; }
        public string AttachmentKind { get; set; } = "ANNOUNCEMENT_ATTACHMENT";
        public string FileName { get; set; } = string.Empty;
        public string StoredFileName { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
        public long FileSize { get; set; }
        public DateTime UploadedAt { get; set; }
    }

    private static object ToAttachmentDto(AttachmentRow row)
    {
        var ext = Path.GetExtension(row.FileName).ToLowerInvariant();
        return new
        {
            attachmentId = row.AttachmentId,
            id = row.AttachmentId,
            announcementId = row.AnnouncementId,
            collegeId = row.CollegeId,
            attachmentKind = row.AttachmentKind,
            fileName = row.FileName,
            contentType = row.ContentType,
            fileType = string.IsNullOrEmpty(ext) ? "FILE" : ext.TrimStart('.').ToUpperInvariant(),
            extension = ext,
            fileSize = row.FileSize,
            uploadedAt = row.UploadedAt.ToString("yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture),
            viewUrl = $"/api/v1/announcements/{row.AnnouncementId}/attachments/{row.AttachmentId}/download?collegeId={row.CollegeId}&inline=true",
            downloadUrl = $"/api/v1/announcements/{row.AnnouncementId}/attachments/{row.AttachmentId}/download?collegeId={row.CollegeId}",
        };
    }

    private static async Task<Dictionary<long, List<object>>> ReadAttachmentsMapAsync(
        MySqlConnection db,
        long collegeId,
        IEnumerable<long> announcementIds,
        CancellationToken ct)
    {
        var ids = announcementIds.Distinct().ToArray();
        var map = new Dictionary<long, List<object>>();
        if (ids.Length == 0) return map;

        var rows = await db.QueryAsync<AttachmentRow>(new CommandDefinition("""
            SELECT attachment_id AS AttachmentId,
                   announcement_id AS AnnouncementId,
                   college_id AS CollegeId,
                   attachment_kind AS AttachmentKind,
                   original_file_name AS FileName,
                   stored_file_name AS StoredFileName,
                   content_type AS ContentType,
                   file_size_bytes AS FileSize,
                   uploaded_at AS UploadedAt
            FROM college_announcement_attachments
            WHERE college_id = @CollegeId
              AND announcement_id IN @Ids
              AND deleted_at IS NULL
            ORDER BY attachment_id ASC
            """, new { CollegeId = collegeId, Ids = ids }, cancellationToken: ct));

        foreach (var row in rows)
        {
            if (!map.TryGetValue(row.AnnouncementId, out var list))
            {
                list = [];
                map[row.AnnouncementId] = list;
            }
            list.Add(ToAttachmentDto(row));
        }
        return map;
    }

    public async Task<object> UploadAttachmentAsync(
        long collegeId,
        long actor,
        long announcementId,
        IFormFile file,
        string contentRootPath,
        CancellationToken ct)
    {
        Require(file is not null && file.Length > 0, "Choose a non-empty .xlsx, .xls, or .pdf file to upload.", "INVALID_FILE");
        Require(file!.Length <= 10 * 1024 * 1024, "Attachment size cannot exceed 10 MB.", "FILE_TOO_LARGE");

        var originalName = Path.GetFileName(file.FileName ?? string.Empty).Trim();
        var ext = Path.GetExtension(originalName).ToLowerInvariant();
        Require(ext is ".xlsx" or ".xls" or ".pdf",
            "Only Excel (.xlsx, .xls) and PDF (.pdf) files are allowed.", "UNSUPPORTED_FILE_TYPE");

        byte[] bytes;
        using (var ms = new MemoryStream((int)file.Length))
        {
            await file.CopyToAsync(ms, ct);
            bytes = ms.ToArray();
        }
        if (ext == ".pdf")
            Require(bytes.Length >= 4 && bytes[0] == 0x25 && bytes[1] == 0x50 && bytes[2] == 0x44 && bytes[3] == 0x46,
                "The uploaded file is not a valid PDF document.", "INVALID_FILE");
        else if (ext == ".xlsx")
            Require(bytes.Length >= 2 && bytes[0] == 0x50 && bytes[1] == 0x4B,
                "The uploaded file is not a valid .xlsx workbook.", "INVALID_FILE");

        var sha256 = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant();

        await using var db = await OpenAsync(ct);
        await EnsureSchemaAsync(db, ct);

        var category = await db.ExecuteScalarAsync<string?>(new CommandDefinition("""
            SELECT category FROM college_announcements
            WHERE announcement_id = @Id AND college_id = @CollegeId AND deleted_at IS NULL
            LIMIT 1
            """, new { Id = announcementId, CollegeId = collegeId }, cancellationToken: ct));
        Require(category is not null, "Announcement not found in this college.", "NOT_FOUND", 404);

        var storedName = $"{Guid.NewGuid():N}{ext}";
        var folder = Path.Combine(contentRootPath, "wwwroot", "uploads", "announcements",
            collegeId.ToString(CultureInfo.InvariantCulture),
            announcementId.ToString(CultureInfo.InvariantCulture));
        Directory.CreateDirectory(folder);
        var fullPath = Path.Combine(folder, storedName);
        await File.WriteAllBytesAsync(fullPath, bytes, ct);

        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ".xls" => "application/vnd.ms-excel",
            _ => "application/octet-stream"
        };
        var attachmentKind = string.Equals(category, "Examination", StringComparison.OrdinalIgnoreCase)
            ? "EXAM_SCHEDULE"
            : "ANNOUNCEMENT_ATTACHMENT";

        var attachmentId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            INSERT INTO college_announcement_attachments
                (announcement_id, college_id, attachment_kind, original_file_name, stored_file_name, content_type, file_size_bytes, sha256_hash, uploaded_by)
            VALUES
                (@AnnouncementId, @CollegeId, @AttachmentKind, @FileName, @StoredFileName, @ContentType, @FileSize, @Sha256, @UploadedBy);
            SELECT LAST_INSERT_ID();
            """, new
        {
            AnnouncementId = announcementId,
            CollegeId = collegeId,
            AttachmentKind = attachmentKind,
            FileName = originalName,
            StoredFileName = storedName,
            ContentType = contentType,
            FileSize = (long)bytes.Length,
            Sha256 = sha256,
            UploadedBy = actor,
        }, cancellationToken: ct));

        var saved = await db.QuerySingleAsync<AttachmentRow>(new CommandDefinition("""
            SELECT attachment_id AS AttachmentId,
                   announcement_id AS AnnouncementId,
                   college_id AS CollegeId,
                   attachment_kind AS AttachmentKind,
                   original_file_name AS FileName,
                   stored_file_name AS StoredFileName,
                   content_type AS ContentType,
                   file_size_bytes AS FileSize,
                   uploaded_at AS UploadedAt
            FROM college_announcement_attachments
            WHERE attachment_id = @AttachmentId
            LIMIT 1
            """, new { AttachmentId = attachmentId }, cancellationToken: ct));

        return ToAttachmentDto(saved);
    }

    public async Task DeleteAttachmentAsync(long collegeId, long actor, long announcementId, long attachmentId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        await EnsureSchemaAsync(db, ct);

        var affected = await db.ExecuteAsync(new CommandDefinition("""
            UPDATE college_announcement_attachments
            SET deleted_at = UTC_TIMESTAMP(),
                deleted_by = @Actor
            WHERE attachment_id = @AttachmentId
              AND announcement_id = @AnnouncementId
              AND college_id = @CollegeId
              AND deleted_at IS NULL
            """, new { AttachmentId = attachmentId, AnnouncementId = announcementId, CollegeId = collegeId, Actor = actor }, cancellationToken: ct));
        Require(affected > 0, "Attachment not found in this college.", "NOT_FOUND", 404);
    }

    public async Task<(string FullPath, string FileName, string ContentType)> GetAttachmentForDownloadAsync(
        HttpContext httpContext,
        long collegeId,
        long actor,
        long announcementId,
        long attachmentId,
        string contentRootPath,
        CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        await EnsureSchemaAsync(db, ct);

        var isAdmin = BTech.Services.CollegeDataScope.HasRole(httpContext, "SUPER_ADMIN")
            || BTech.Services.CollegeDataScope.HasRole(httpContext, "COLLEGE_ADMIN");
        if (!isAdmin)
        {
            await GetPortalAsync(httpContext, collegeId, actor, announcementId, ct);
        }

        var row = await db.QueryFirstOrDefaultAsync<AttachmentRow>(new CommandDefinition("""
            SELECT attachment_id AS AttachmentId,
                   announcement_id AS AnnouncementId,
                   college_id AS CollegeId,
                   attachment_kind AS AttachmentKind,
                   original_file_name AS FileName,
                   stored_file_name AS StoredFileName,
                   content_type AS ContentType,
                   file_size_bytes AS FileSize,
                   uploaded_at AS UploadedAt
            FROM college_announcement_attachments
            WHERE attachment_id = @AttachmentId
              AND announcement_id = @AnnouncementId
              AND college_id = @CollegeId
              AND deleted_at IS NULL
            LIMIT 1
            """, new { AttachmentId = attachmentId, AnnouncementId = announcementId, CollegeId = collegeId }, cancellationToken: ct));

        Require(row is not null, "Attachment not found.", "NOT_FOUND", 404);
        var fullPath = Path.Combine(contentRootPath, "wwwroot", "uploads", "announcements",
            collegeId.ToString(CultureInfo.InvariantCulture),
            announcementId.ToString(CultureInfo.InvariantCulture),
            row!.StoredFileName);
        Require(File.Exists(fullPath), "The attachment file is no longer available on the server.", "FILE_MISSING", 404);
        return (fullPath, row.FileName, row.ContentType);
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

    private static async Task<string> NextExamReferenceAsync(
        MySqlConnection db,
        MySqlTransaction transaction,
        long collegeId,
        ExamReferenceContext context,
        CancellationToken ct)
    {
        var yearCode = context.AcademicYearName.Length > 24
            ? context.AcademicYearName[..24]
            : context.AcademicYearName;
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_announcement_sequences (college_id, category_code, academic_year_code, last_seq)
            SELECT @CollegeId, 'EXAM', @YearCode,
                   COALESCE(MAX(CASE
                       WHEN SUBSTRING_INDEX(a.reference_no, '/', -1) REGEXP '^[0-9]+$'
                       THEN CAST(SUBSTRING_INDEX(a.reference_no, '/', -1) AS UNSIGNED)
                       ELSE 0
                   END), 0) + 1
            FROM college_announcements a
            WHERE a.college_id = @CollegeId
              AND a.academic_year_id = @AcademicYearId
              AND a.category = 'Examination'
              AND a.reference_no LIKE CONCAT('EXAM/', @AcademicYearName, '/%')
            ON DUPLICATE KEY UPDATE last_seq = last_seq + 1;
            """, new { CollegeId = collegeId, context.AcademicYearId, context.AcademicYearName, YearCode = yearCode }, transaction, cancellationToken: ct));
        var sequence = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
            SELECT last_seq
            FROM college_announcement_sequences
            WHERE college_id = @CollegeId AND category_code = 'EXAM' AND academic_year_code = @YearCode
            FOR UPDATE;
            """, new { CollegeId = collegeId, YearCode = yearCode }, transaction, cancellationToken: ct));
        return $"EXAM/{context.AcademicYearName}/{sequence.ToString("D4", CultureInfo.InvariantCulture)}";
    }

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

    private sealed class ExamReferenceContext
    {
        public long AcademicYearId { get; set; }
        public string AcademicYearName { get; set; } = string.Empty;
    }

    private sealed class ExistingAnnouncement
    {
        public string Category { get; set; } = string.Empty;
        public string? ReferenceNo { get; set; }
    }

    private sealed class AnnouncementRow
    {
        public long AnnouncementId { get; set; }
        public long CollegeId { get; set; }
        public string? CollegeName { get; set; }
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
        public long? ExamScheduleId { get; set; }
        public long? ExamId { get; set; }
        public string? ExamCode { get; set; }
        public string? ExamName { get; set; }
        public string? ExamAcademicYearName { get; set; }
        public long? ExamSubjectId { get; set; }
        public string? ExamSubjectCode { get; set; }
        public string? ExamSubjectName { get; set; }
        public long? ExamSectionId { get; set; }
        public string? ExamSectionName { get; set; }
        public long? ExamClassroomId { get; set; }
        public string? ExamClassroomName { get; set; }
        public DateTime? ExamDate { get; set; }
        public string? ExamStartTime { get; set; }
        public string? ExamEndTime { get; set; }
        public string? ExamReportingTime { get; set; }
        public string? ExamInstructions { get; set; }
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
}
