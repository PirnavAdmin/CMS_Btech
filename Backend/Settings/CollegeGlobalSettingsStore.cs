using System.Globalization;
using System.Text.RegularExpressions;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Settings;

public sealed class NumberSeriesUpdateRequest
{
    public string? Status { get; set; }
    public string? Prefix { get; set; }
    public string? FormatPattern { get; set; }
    public int NumberLength { get; set; }
    public long StartNumber { get; set; }
    public bool ResetOnAcademicYear { get; set; }
    public string? Description { get; set; }
}

public sealed class NumberSeriesRecord
{
    public string Id { get; set; } = string.Empty;
    public long CollegeId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Status { get; set; } = "Active";
    public string Prefix { get; set; } = string.Empty;
    public string FormatPattern { get; set; } = "{PREFIX}-{YYYY}-{SEQ}";
    public int NumberLength { get; set; } = 4;
    public long StartNumber { get; set; } = 1;
    public long NextNumber { get; set; } = 1;
    public bool ResetOnAcademicYear { get; set; } = true;
    public string Description { get; set; } = string.Empty;
    public string SamplePreview { get; set; } = string.Empty;
    public DateTime? UpdatedAt { get; set; }
}

public sealed class AttendancePolicyRecord
{
    public long CollegeId { get; set; }
    public int MinAttendancePercent { get; set; } = 75;
    public int CondonationAttendancePercent { get; set; } = 65;
    public int AttendanceEditWindowHours { get; set; } = 48;
    public DateTime? UpdatedAt { get; set; }
}

public sealed class AttendancePolicyUpdateRequest
{
    public int MinAttendancePercent { get; set; }
    public int CondonationAttendancePercent { get; set; }
    public int AttendanceEditWindowHours { get; set; }
}

/// <summary>
/// College-scoped MySQL persistence for Global Settings: ID/Number Series and
/// institutional Attendance Policy thresholds.
/// </summary>
internal sealed class CollegeGlobalSettingsStore
{
    private readonly string _connectionString;
    private static readonly SemaphoreSlim SchemaGate = new(1, 1);
    private static volatile bool _schemaReady;

    private sealed record SeriesSeed(
        string Id,
        string Name,
        string Category,
        string Prefix,
        string FormatPattern,
        int NumberLength,
        long StartNumber,
        bool ResetOnAcademicYear,
        string Description);

    private static readonly SeriesSeed[] DefaultSeriesSeeds =
    {
        new("student-admission", "Student Admission Number", "Students", "ADM", "{PREFIX}-{YYYY}-{SEQ}", 4, 1, true, "Automatic admission/registration numbers assigned to newly admitted students."),
        new("teaching-staff", "Teaching Staff ID", "Staff", "FAC", "{PREFIX}-{YYYY}-{SEQ}", 3, 1, false, "Employee IDs assigned to faculty and academic teaching staff."),
        new("non-teaching-staff", "Non-Teaching Staff ID", "Staff", "STF", "{PREFIX}-{YYYY}-{SEQ}", 3, 1, false, "Employee IDs assigned to administrative, technical, and support staff."),
        new("examination-code", "Examination Code", "Examinations", "EXM", "{PREFIX}-{YY}-{SEQ}", 4, 1, true, "Unique examination batch codes generated for exam timetables and hall tickets."),
        new("receipt-number", "Receipt Number", "Finance", "FEE", "{PREFIX}-{YYYY}-{SEQ}", 5, 1, true, "Official receipt serial numbers generated for student fee payments."),
        new("room-id", "Rooms & Classrooms ID", "Facilities", "RM", "{PREFIX}-{SEQ}", 4, 1, false, "Configurable ID format for rooms and classrooms."),
        new("section-id", "Section ID", "Academics", "SEC", "{PREFIX}-{SEQ}", 4, 1, false, "Configurable ID format for academic sections."),
    };

    public CollegeGlobalSettingsStore(IConfiguration configuration) =>
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("DefaultConnection is required.");

    private static void Require(bool condition, string message, string code = "INVALID_GLOBAL_SETTING", int status = 400)
    {
        if (!condition) throw new ContractException(status, code, message);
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
                CREATE TABLE IF NOT EXISTS college_number_series (
                    college_id BIGINT NOT NULL,
                    series_id VARCHAR(64) NOT NULL,
                    name VARCHAR(120) NOT NULL,
                    category VARCHAR(60) NOT NULL,
                    status VARCHAR(20) NOT NULL DEFAULT 'Active',
                    prefix VARCHAR(30) NOT NULL,
                    format_pattern VARCHAR(80) NOT NULL DEFAULT '{PREFIX}-{YYYY}-{SEQ}',
                    number_length INT NOT NULL DEFAULT 4,
                    start_number BIGINT NOT NULL DEFAULT 1,
                    next_number BIGINT NOT NULL DEFAULT 1,
                    reset_on_academic_year TINYINT(1) NOT NULL DEFAULT 1,
                    description VARCHAR(300) NOT NULL DEFAULT '',
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL,
                    PRIMARY KEY (college_id, series_id),
                    KEY idx_college_number_series_status (college_id, status)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_attendance_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    min_attendance_percent INT NOT NULL DEFAULT 75,
                    condonation_attendance_percent INT NOT NULL DEFAULT 65,
                    attendance_edit_window_hours INT NOT NULL DEFAULT 48,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
                """, cancellationToken: ct));
            _schemaReady = true;
        }
        finally
        {
            SchemaGate.Release();
        }
    }

    private static async Task SeedSeriesForCollegeAsync(MySqlConnection db, long collegeId, CancellationToken ct)
    {
        const string sql = """
            INSERT IGNORE INTO college_number_series
            (college_id, series_id, name, category, status, prefix, format_pattern, number_length, start_number, next_number, reset_on_academic_year, description)
            VALUES
            (@collegeId, @Id, @Name, @Category, 'Active', @Prefix, @FormatPattern, @NumberLength, @StartNumber, @StartNumber, @ResetOnAcademicYear, @Description);
            """;

        foreach (var seed in DefaultSeriesSeeds)
        {
            await db.ExecuteAsync(new CommandDefinition(sql, new
            {
                collegeId,
                seed.Id,
                seed.Name,
                seed.Category,
                seed.Prefix,
                seed.FormatPattern,
                seed.NumberLength,
                seed.StartNumber,
                ResetOnAcademicYear = seed.ResetOnAcademicYear ? 1 : 0,
                seed.Description
            }, cancellationToken: ct));
        }
    }

    public static string BuildSamplePreview(string prefix, string pattern, int length, long sequence)
    {
        var yearFull = DateTime.UtcNow.ToString("yyyy", CultureInfo.InvariantCulture);
        var yearShort = DateTime.UtcNow.ToString("yy", CultureInfo.InvariantCulture);
        var paddedSeq = Math.Max(1L, sequence).ToString(CultureInfo.InvariantCulture).PadLeft(Math.Clamp(length, 2, 10), '0');
        var raw = (pattern ?? "{PREFIX}-{YYYY}-{SEQ}")
            .Replace("{PREFIX}", prefix ?? string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace("{YYYY}", yearFull, StringComparison.OrdinalIgnoreCase)
            .Replace("{YY}", yearShort, StringComparison.OrdinalIgnoreCase)
            .Replace("{SEQ}", paddedSeq, StringComparison.OrdinalIgnoreCase);

        if (!raw.Contains(paddedSeq, StringComparison.Ordinal))
        {
            raw = string.IsNullOrWhiteSpace(raw) ? paddedSeq : $"{raw}-{paddedSeq}";
        }
        return raw;
    }

    public async Task<List<NumberSeriesRecord>> ListNumberSeriesAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        await SeedSeriesForCollegeAsync(db, collegeId, ct);

        var rows = (await db.QueryAsync<NumberSeriesRecord>(new CommandDefinition("""
            SELECT series_id AS Id, college_id AS CollegeId, name AS Name, category AS Category,
                   status AS Status, prefix AS Prefix, format_pattern AS FormatPattern,
                   number_length AS NumberLength, start_number AS StartNumber, next_number AS NextNumber,
                   reset_on_academic_year AS ResetOnAcademicYear, description AS Description, updated_at AS UpdatedAt
            FROM college_number_series
            WHERE college_id = @collegeId
            ORDER BY FIELD(series_id, 'student-admission', 'teaching-staff', 'non-teaching-staff', 'examination-code', 'receipt-number', 'room-id', 'section-id'), name;
            """, new { collegeId }, cancellationToken: ct))).ToList();

        foreach (var row in rows)
        {
            row.SamplePreview = BuildSamplePreview(row.Prefix, row.FormatPattern, row.NumberLength, row.NextNumber);
        }
        return rows;
    }

    public async Task<NumberSeriesRecord> GetNumberSeriesAsync(long collegeId, string seriesId, CancellationToken ct)
    {
        var list = await ListNumberSeriesAsync(collegeId, ct);
        return list.FirstOrDefault(item => string.Equals(item.Id, seriesId, StringComparison.OrdinalIgnoreCase))
            ?? throw new ContractException(404, "SERIES_NOT_FOUND", "The requested number series was not found.");
    }

    public async Task<NumberSeriesRecord> SaveNumberSeriesAsync(long collegeId, long actorId, string seriesId, NumberSeriesUpdateRequest request, CancellationToken ct)
    {
        var normalizedId = (seriesId ?? string.Empty).Trim().ToLowerInvariant();
        var seed = DefaultSeriesSeeds.FirstOrDefault(s => s.Id == normalizedId)
            ?? throw new ContractException(404, "SERIES_NOT_FOUND", "Unsupported number series.");

        var status = string.Equals(request.Status?.Trim(), "Inactive", StringComparison.OrdinalIgnoreCase)
            ? "Inactive"
            : "Active";

        var prefix = (request.Prefix ?? string.Empty).Trim().ToUpperInvariant();
        Require(!string.IsNullOrWhiteSpace(prefix), "Prefix is required.");
        Require(prefix.Length <= 20 && Regex.IsMatch(prefix, @"^[A-Z0-9_-]+$"), "Prefix may contain only letters, digits, hyphens, or underscores (max 20 chars).");

        var pattern = string.IsNullOrWhiteSpace(request.FormatPattern) ? "{PREFIX}-{YYYY}-{SEQ}" : request.FormatPattern.Trim().ToUpperInvariant();
        Require(pattern.Length <= 60, "Format pattern must be 60 characters or fewer.");
        Require(pattern.Contains("{SEQ}", StringComparison.OrdinalIgnoreCase), "Format pattern must include the {SEQ} sequence placeholder.");

        Require(request.NumberLength is >= 2 and <= 10, "Number length must be between 2 and 10 digits.");
        Require(request.StartNumber is >= 1 and <= 9_999_999, "Start number must be between 1 and 9,999,999.");

        var description = (request.Description ?? seed.Description).Trim();
        Require(description.Length <= 300, "Description must be 300 characters or fewer.");

        await using var db = await OpenAsync(ct);
        await SeedSeriesForCollegeAsync(db, collegeId, ct);

        var currentNext = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT next_number FROM college_number_series WHERE college_id = @collegeId AND series_id = @seriesId;",
            new { collegeId, seriesId = normalizedId }, cancellationToken: ct));

        var nextNumber = Math.Max(request.StartNumber, currentNext ?? request.StartNumber);
        if (currentNext.HasValue && request.StartNumber > currentNext.Value)
            nextNumber = request.StartNumber;

        await db.ExecuteAsync(new CommandDefinition("""
            UPDATE college_number_series
            SET status = @status,
                prefix = @prefix,
                format_pattern = @pattern,
                number_length = @numberLength,
                start_number = @startNumber,
                next_number = @nextNumber,
                reset_on_academic_year = @resetOnAcademicYear,
                description = @description,
                updated_by = @actorId,
                updated_at = UTC_TIMESTAMP()
            WHERE college_id = @collegeId AND series_id = @seriesId;
            """, new
        {
            collegeId,
            seriesId = normalizedId,
            status,
            prefix,
            pattern,
            numberLength = request.NumberLength,
            startNumber = request.StartNumber,
            nextNumber,
            resetOnAcademicYear = request.ResetOnAcademicYear ? 1 : 0,
            description,
            actorId
        }, cancellationToken: ct));

        return await GetNumberSeriesAsync(collegeId, normalizedId, ct);
    }

    public async Task<AttendancePolicyRecord> GetAttendancePolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<AttendancePolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   min_attendance_percent AS MinAttendancePercent,
                   condonation_attendance_percent AS CondonationAttendancePercent,
                   attendance_edit_window_hours AS AttendanceEditWindowHours,
                   updated_at AS UpdatedAt
            FROM college_attendance_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new AttendancePolicyRecord { CollegeId = collegeId };
    }

    public async Task<AttendancePolicyRecord> SaveAttendancePolicyAsync(long collegeId, long actorId, AttendancePolicyUpdateRequest request, CancellationToken ct)
    {
        Require(request.MinAttendancePercent is >= 40 and <= 99, "Minimum attendance % must be between 40 and 99.");
        Require(request.CondonationAttendancePercent is >= 0 and <= 99, "Critical / condonation attendance % must be between 0 and 99.");
        Require(request.CondonationAttendancePercent <= request.MinAttendancePercent, "Critical / condonation % cannot exceed Minimum attendance %.");
        Require(request.AttendanceEditWindowHours is >= 1 and <= 720, "Attendance edit lock window must be between 1 and 720 hours.");

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_attendance_policies
                (college_id, min_attendance_percent, condonation_attendance_percent, attendance_edit_window_hours, updated_by, updated_at)
            VALUES
                (@collegeId, @minPct, @condPct, @editHours, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                min_attendance_percent = VALUES(min_attendance_percent),
                condonation_attendance_percent = VALUES(condonation_attendance_percent),
                attendance_edit_window_hours = VALUES(attendance_edit_window_hours),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            minPct = request.MinAttendancePercent,
            condPct = request.CondonationAttendancePercent,
            editHours = request.AttendanceEditWindowHours,
            actorId
        }, cancellationToken: ct));

        return await GetAttendancePolicyAsync(collegeId, ct);
    }
}
