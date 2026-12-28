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

public sealed class ExamPolicyRecord
{
    public long CollegeId { get; set; }
    public int InternalPassPercent { get; set; } = 40;
    public int ExternalPassPercent { get; set; } = 35;
    public int OverallPassPercent { get; set; } = 40;
    public string GradingScale { get; set; } = "10-Point CGPA";
    public int MaxGraceMarks { get; set; } = 5;
    public bool AllowSupplementaryWithBacklogs { get; set; } = true;
    public DateTime? UpdatedAt { get; set; }
}

public sealed class ExamPolicyUpdateRequest
{
    public int InternalPassPercent { get; set; }
    public int ExternalPassPercent { get; set; }
    public int OverallPassPercent { get; set; }
    public string GradingScale { get; set; } = "10-Point CGPA";
    public int MaxGraceMarks { get; set; }
    public bool AllowSupplementaryWithBacklogs { get; set; }
}

public sealed class FeePolicyRecord
{
    public long CollegeId { get; set; }
    public int LateFeeGraceDays { get; set; } = 7;
    public decimal LateFeePerDay { get; set; } = 50m;
    public bool AllowPartialPayment { get; set; } = true;
    public string ReceiptFooterNote { get; set; } = "System-generated receipt. Valid without physical signature.";
    public DateTime? UpdatedAt { get; set; }
}

public sealed class FeePolicyUpdateRequest
{
    public int LateFeeGraceDays { get; set; }
    public decimal LateFeePerDay { get; set; }
    public bool AllowPartialPayment { get; set; }
    public string ReceiptFooterNote { get; set; } = string.Empty;
}

public sealed class PromotionPolicyRecord
{
    public long CollegeId { get; set; }
    public int CondonationMinPercent { get; set; } = 65;
    public decimal CondonationFeeAmount { get; set; } = 500m;
    public int MaxBacklogsForPromotion { get; set; } = 4;
    public int MinCreditsForPromotionPercent { get; set; } = 50;
    public string DetentionMode { get; set; } = "Both";
    public bool AllowProvisionalPromotion { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public sealed class PromotionPolicyUpdateRequest
{
    public int CondonationMinPercent { get; set; }
    public decimal CondonationFeeAmount { get; set; }
    public int MaxBacklogsForPromotion { get; set; }
    public int MinCreditsForPromotionPercent { get; set; }
    public string DetentionMode { get; set; } = "Both";
    public bool AllowProvisionalPromotion { get; set; }
}

public sealed class HallTicketPolicyRecord
{
    public long CollegeId { get; set; }
    public bool BlockHallTicketOnFeeDues { get; set; } = true;
    public decimal AllowedFeeDueGraceAmount { get; set; }
    public bool BlockHallTicketOnLowAttendance { get; set; } = true;
    public string HallTicketSignatoryTitle { get; set; } = "Controller of Examinations";
    public string CertificateSignatoryTitle { get; set; } = "Principal";
    public DateTime? UpdatedAt { get; set; }
}

public sealed class HallTicketPolicyUpdateRequest
{
    public bool BlockHallTicketOnFeeDues { get; set; }
    public decimal AllowedFeeDueGraceAmount { get; set; }
    public bool BlockHallTicketOnLowAttendance { get; set; }
    public string HallTicketSignatoryTitle { get; set; } = string.Empty;
    public string CertificateSignatoryTitle { get; set; } = string.Empty;
}

public sealed class NotificationPolicyRecord
{
    public long CollegeId { get; set; }
    public bool EnableAttendanceShortageAlerts { get; set; } = true;
    public bool EnableFeeDueReminders { get; set; } = true;
    public bool EnableExamResultAlerts { get; set; } = true;
    public bool EnableParentAlerts { get; set; } = true;
    public string PreferredChannel { get; set; } = "Email & SMS";
    public string AlertSenderName { get; set; } = "Academic Office";
    public string SupportContactEmail { get; set; } = string.Empty;
    public DateTime? UpdatedAt { get; set; }
}

public sealed class NotificationPolicyUpdateRequest
{
    public bool EnableAttendanceShortageAlerts { get; set; }
    public bool EnableFeeDueReminders { get; set; }
    public bool EnableExamResultAlerts { get; set; }
    public bool EnableParentAlerts { get; set; }
    public string PreferredChannel { get; set; } = "Email & SMS";
    public string AlertSenderName { get; set; } = string.Empty;
    public string SupportContactEmail { get; set; } = string.Empty;
}

public sealed class RegulationRecord
{
    public long RegulationId { get; set; }
    public long CollegeId { get; set; }
    public string RegulationCode { get; set; } = string.Empty;
    public string RegulationName { get; set; } = string.Empty;
    public int EffectiveFromYear { get; set; }
    public int? EffectiveToYear { get; set; }
    public int TotalCredits { get; set; } = 160;
    public int DurationYears { get; set; } = 4;
    public int TotalSemesters { get; set; } = 8;
    public int MinAttendancePercent { get; set; } = 75;
    public int CondonationMinPercent { get; set; } = 65;
    public int InternalPassPercent { get; set; } = 35;
    public int ExternalPassPercent { get; set; } = 35;
    public int OverallPassPercent { get; set; } = 40;
    public string GradingScale { get; set; } = "10-Point CGPA";
    public int MinCreditsForPromotionPercent { get; set; } = 50;
    public int MaxBacklogsForPromotion { get; set; } = 4;
    public int MaxSupplementaryAttempts { get; set; } = 6;
    public bool AllowGraceMarks { get; set; } = true;
    public int MaxGraceMarks { get; set; } = 5;
    public bool IsDefault { get; set; }
    public string Status { get; set; } = "Active";
    public string Description { get; set; } = string.Empty;
    public DateTime? CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public sealed class RegulationSaveRequest
{
    public string RegulationCode { get; set; } = string.Empty;
    public string RegulationName { get; set; } = string.Empty;
    public int EffectiveFromYear { get; set; }
    public int? EffectiveToYear { get; set; }
    public int TotalCredits { get; set; } = 160;
    public int DurationYears { get; set; } = 4;
    public int TotalSemesters { get; set; } = 8;
    public int MinAttendancePercent { get; set; } = 75;
    public int CondonationMinPercent { get; set; } = 65;
    public int InternalPassPercent { get; set; } = 35;
    public int ExternalPassPercent { get; set; } = 35;
    public int OverallPassPercent { get; set; } = 40;
    public string GradingScale { get; set; } = "10-Point CGPA";
    public int MinCreditsForPromotionPercent { get; set; } = 50;
    public int MaxBacklogsForPromotion { get; set; } = 4;
    public int MaxSupplementaryAttempts { get; set; } = 6;
    public bool AllowGraceMarks { get; set; } = true;
    public int MaxGraceMarks { get; set; } = 5;
    public bool IsDefault { get; set; }
    public string Status { get; set; } = "Active";
    public string? Description { get; set; }
}

public sealed class BrandingRecord
{
    public long CollegeId { get; set; }
    public string LogoDataUrl { get; set; } = string.Empty;
    public int LogoSize { get; set; } = 38;
    public string FirstLineText { get; set; } = string.Empty;
    public string FirstLineColor { get; set; } = "#111827";
    public int FirstLineSize { get; set; } = 14;
    public string FirstLineWeight { get; set; } = "700";
    public string FirstLineAlign { get; set; } = "left";
    public string SecondLineText { get; set; } = "College Administration";
    public string SecondLineColor { get; set; } = "#4b5563";
    public int SecondLineSize { get; set; } = 11;
    public string SecondLineWeight { get; set; } = "500";
    public string SecondLineAlign { get; set; } = "left";
    public string TaglineText { get; set; } = string.Empty;
    public string TaglineColor { get; set; } = "#6b7280";
    public int TaglineSize { get; set; } = 10;
    public string TaglineWeight { get; set; } = "600";
    public string TaglineAlign { get; set; } = "left";
    public DateTime? UpdatedAt { get; set; }
}

public sealed class BrandingUpdateRequest
{
    public string? LogoDataUrl { get; set; }
    public int LogoSize { get; set; } = 38;
    public string? FirstLineText { get; set; }
    public string? FirstLineColor { get; set; }
    public int FirstLineSize { get; set; } = 14;
    public string? FirstLineWeight { get; set; }
    public string? FirstLineAlign { get; set; }
    public string? SecondLineText { get; set; }
    public string? SecondLineColor { get; set; }
    public int SecondLineSize { get; set; } = 11;
    public string? SecondLineWeight { get; set; }
    public string? SecondLineAlign { get; set; }
    public string? TaglineText { get; set; }
    public string? TaglineColor { get; set; }
    public int TaglineSize { get; set; } = 10;
    public string? TaglineWeight { get; set; }
    public string? TaglineAlign { get; set; }
}

/// <summary>
/// College-scoped MySQL persistence for Global Settings: ID/Number Series and
/// institutional Attendance, Examination, and Fee policies.
/// </summary>
public sealed class CollegeGlobalSettingsStore
{
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    private static readonly SemaphoreSlim SchemaGate = new(1, 1);
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, bool> ReadyDatabases = new(StringComparer.OrdinalIgnoreCase);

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

    public CollegeGlobalSettingsStore(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections) =>
        _tenantConnections = tenantConnections;

    private static void Require(bool condition, string message, string code = "INVALID_GLOBAL_SETTING", int status = 400)
    {
        if (!condition) throw new ContractException(status, code, message);
    }

    private async Task<MySqlConnection> OpenAsync(CancellationToken ct)
    {
        var db = _tenantConnections.CreateConnection();
        await db.OpenAsync(ct);
        await EnsureSchemaAsync(db, ct);
        return db;
    }

    private static async Task EnsureSchemaAsync(MySqlConnection db, CancellationToken ct)
    {
        var dbKey = db.Database ?? "default";
        if (ReadyDatabases.ContainsKey(dbKey)) return;
        await SchemaGate.WaitAsync(ct);
        try
        {
            if (ReadyDatabases.ContainsKey(dbKey)) return;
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

                CREATE TABLE IF NOT EXISTS college_exam_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    internal_pass_percent INT NOT NULL DEFAULT 40,
                    external_pass_percent INT NOT NULL DEFAULT 35,
                    overall_pass_percent INT NOT NULL DEFAULT 40,
                    grading_scale VARCHAR(40) NOT NULL DEFAULT '10-Point CGPA',
                    max_grace_marks INT NOT NULL DEFAULT 5,
                    allow_supplementary_with_backlogs TINYINT(1) NOT NULL DEFAULT 1,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_fee_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    late_fee_grace_days INT NOT NULL DEFAULT 7,
                    late_fee_per_day DECIMAL(10,2) NOT NULL DEFAULT 50.00,
                    allow_partial_payment TINYINT(1) NOT NULL DEFAULT 1,
                    receipt_footer_note VARCHAR(300) NOT NULL DEFAULT 'System-generated receipt. Valid without physical signature.',
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_promotion_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    condonation_min_percent INT NOT NULL DEFAULT 65,
                    condonation_fee_amount DECIMAL(10,2) NOT NULL DEFAULT 500.00,
                    max_backlogs_for_promotion INT NOT NULL DEFAULT 4,
                    min_credits_for_promotion_percent INT NOT NULL DEFAULT 50,
                    detention_mode VARCHAR(30) NOT NULL DEFAULT 'Both',
                    allow_provisional_promotion TINYINT(1) NOT NULL DEFAULT 0,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_hall_ticket_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    block_hall_ticket_on_fee_dues TINYINT(1) NOT NULL DEFAULT 1,
                    allowed_fee_due_grace_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
                    block_hall_ticket_on_low_attendance TINYINT(1) NOT NULL DEFAULT 1,
                    hall_ticket_signatory_title VARCHAR(100) NOT NULL DEFAULT 'Controller of Examinations',
                    certificate_signatory_title VARCHAR(100) NOT NULL DEFAULT 'Principal',
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_notification_policies (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    enable_attendance_shortage_alerts TINYINT(1) NOT NULL DEFAULT 1,
                    enable_fee_due_reminders TINYINT(1) NOT NULL DEFAULT 1,
                    enable_exam_result_alerts TINYINT(1) NOT NULL DEFAULT 1,
                    enable_parent_alerts TINYINT(1) NOT NULL DEFAULT 1,
                    preferred_channel VARCHAR(40) NOT NULL DEFAULT 'Email & SMS',
                    alert_sender_name VARCHAR(100) NOT NULL DEFAULT 'Academic Office',
                    support_contact_email VARCHAR(150) NOT NULL DEFAULT '',
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_regulations (
                    regulation_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    college_id BIGINT NOT NULL,
                    regulation_code VARCHAR(20) NOT NULL,
                    regulation_name VARCHAR(150) NOT NULL,
                    effective_from_year INT NOT NULL,
                    effective_to_year INT NULL,
                    total_credits INT NOT NULL DEFAULT 160,
                    duration_years INT NOT NULL DEFAULT 4,
                    total_semesters INT NOT NULL DEFAULT 8,
                    min_attendance_percent INT NOT NULL DEFAULT 75,
                    condonation_min_percent INT NOT NULL DEFAULT 65,
                    internal_pass_percent INT NOT NULL DEFAULT 35,
                    external_pass_percent INT NOT NULL DEFAULT 35,
                    overall_pass_percent INT NOT NULL DEFAULT 40,
                    grading_scale VARCHAR(40) NOT NULL DEFAULT '10-Point CGPA',
                    min_credits_for_promotion_percent INT NOT NULL DEFAULT 50,
                    max_backlogs_for_promotion INT NOT NULL DEFAULT 4,
                    max_supplementary_attempts INT NOT NULL DEFAULT 6,
                    allow_grace_marks TINYINT(1) NOT NULL DEFAULT 1,
                    max_grace_marks INT NOT NULL DEFAULT 5,
                    is_default TINYINT(1) NOT NULL DEFAULT 0,
                    status VARCHAR(20) NOT NULL DEFAULT 'Active',
                    description VARCHAR(500) NOT NULL DEFAULT '',
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    created_by BIGINT NULL,
                    updated_by BIGINT NULL,
                    UNIQUE KEY uq_college_regulation_code (college_id, regulation_code)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

                CREATE TABLE IF NOT EXISTS college_branding (
                    college_id BIGINT NOT NULL PRIMARY KEY,
                    logo_data_url MEDIUMTEXT NULL,
                    logo_size INT NOT NULL DEFAULT 38,
                    first_line_text VARCHAR(150) NOT NULL DEFAULT '',
                    first_line_color VARCHAR(16) NOT NULL DEFAULT '#111827',
                    first_line_size INT NOT NULL DEFAULT 14,
                    first_line_weight VARCHAR(8) NOT NULL DEFAULT '700',
                    first_line_align VARCHAR(12) NOT NULL DEFAULT 'left',
                    second_line_text VARCHAR(100) NOT NULL DEFAULT 'College Administration',
                    second_line_color VARCHAR(16) NOT NULL DEFAULT '#4b5563',
                    second_line_size INT NOT NULL DEFAULT 11,
                    second_line_weight VARCHAR(8) NOT NULL DEFAULT '500',
                    second_line_align VARCHAR(12) NOT NULL DEFAULT 'left',
                    tagline_text VARCHAR(100) NOT NULL DEFAULT '',
                    tagline_color VARCHAR(16) NOT NULL DEFAULT '#6b7280',
                    tagline_size INT NOT NULL DEFAULT 10,
                    tagline_weight VARCHAR(8) NOT NULL DEFAULT '600',
                    tagline_align VARCHAR(12) NOT NULL DEFAULT 'left',
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    updated_by BIGINT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
                """, cancellationToken: ct));
            ReadyDatabases[dbKey] = true;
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

    public async Task<string?> TryGenerateNextNumberAsync(long collegeId, string seriesId, CancellationToken ct)
    {
        var normalizedId = (seriesId ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedId) || collegeId <= 0) return null;

        await using var db = await OpenAsync(ct);
        await SeedSeriesForCollegeAsync(db, collegeId, ct);
        await using var tx = await db.BeginTransactionAsync(ct);

        var row = await db.QuerySingleOrDefaultAsync<NumberSeriesRecord>(new CommandDefinition("""
            SELECT series_id AS Id, college_id AS CollegeId, status AS Status, prefix AS Prefix,
                   format_pattern AS FormatPattern, number_length AS NumberLength,
                   start_number AS StartNumber, next_number AS NextNumber
            FROM college_number_series
            WHERE college_id = @collegeId AND series_id = @seriesId
            FOR UPDATE;
            """, new { collegeId, seriesId = normalizedId }, transaction: tx, cancellationToken: ct));

        if (row is null || !string.Equals(row.Status, "Active", StringComparison.OrdinalIgnoreCase))
        {
            await tx.RollbackAsync(ct);
            return null;
        }

        var seq = Math.Max(row.StartNumber, row.NextNumber);
        var generated = BuildSamplePreview(row.Prefix, row.FormatPattern, row.NumberLength, seq);

        await db.ExecuteAsync(new CommandDefinition("""
            UPDATE college_number_series
            SET next_number = @nextSeq,
                updated_at = UTC_TIMESTAMP()
            WHERE college_id = @collegeId AND series_id = @seriesId;
            """, new { collegeId, seriesId = normalizedId, nextSeq = seq + 1 }, transaction: tx, cancellationToken: ct));

        await tx.CommitAsync(ct);
        return generated;
    }

    public async Task<string> ResolveOrGenerateNumberAsync(long collegeId, string seriesId, string? requestedCode, CancellationToken ct)
    {
        var trimmed = (requestedCode ?? string.Empty).Trim();
        var normalizedId = (seriesId ?? string.Empty).Trim().ToLowerInvariant();

        if (string.IsNullOrWhiteSpace(trimmed))
        {
            return await TryGenerateNextNumberAsync(collegeId, normalizedId, ct) ?? string.Empty;
        }

        await using var db = await OpenAsync(ct);
        await SeedSeriesForCollegeAsync(db, collegeId, ct);
        var series = await db.QuerySingleOrDefaultAsync<NumberSeriesRecord>(new CommandDefinition("""
            SELECT status AS Status, prefix AS Prefix
            FROM college_number_series
            WHERE college_id = @collegeId AND series_id = @seriesId;
            """, new { collegeId, seriesId = normalizedId }, cancellationToken: ct));

        if (series is not null
            && string.Equals(series.Status, "Active", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(series.Prefix)
            && trimmed.StartsWith(series.Prefix, StringComparison.OrdinalIgnoreCase))
        {
            return await TryGenerateNextNumberAsync(collegeId, normalizedId, ct) ?? trimmed;
        }

        return trimmed;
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

        var nextNumber = request.StartNumber;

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

    public async Task<ExamPolicyRecord> GetExamPolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<ExamPolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   internal_pass_percent AS InternalPassPercent,
                   external_pass_percent AS ExternalPassPercent,
                   overall_pass_percent AS OverallPassPercent,
                   grading_scale AS GradingScale,
                   max_grace_marks AS MaxGraceMarks,
                   allow_supplementary_with_backlogs AS AllowSupplementaryWithBacklogs,
                   updated_at AS UpdatedAt
            FROM college_exam_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new ExamPolicyRecord { CollegeId = collegeId };
    }

    public async Task<ExamPolicyRecord> SaveExamPolicyAsync(long collegeId, long actorId, ExamPolicyUpdateRequest request, CancellationToken ct)
    {
        Require(request.InternalPassPercent is >= 0 and <= 100, "Internal pass % must be between 0 and 100.");
        Require(request.ExternalPassPercent is >= 0 and <= 100, "External pass % must be between 0 and 100.");
        Require(request.OverallPassPercent is >= 1 and <= 100, "Overall pass % must be between 1 and 100.");
        Require(request.MaxGraceMarks is >= 0 and <= 25, "Maximum grace marks must be between 0 and 25.");
        var scale = (request.GradingScale ?? string.Empty).Trim();
        Require(scale is "10-Point CGPA" or "Percentage" or "4-Point GPA", "Choose a valid grading scale.");

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_exam_policies
                (college_id, internal_pass_percent, external_pass_percent, overall_pass_percent, grading_scale, max_grace_marks, allow_supplementary_with_backlogs, updated_by, updated_at)
            VALUES
                (@collegeId, @internalPct, @externalPct, @overallPct, @scale, @graceMarks, @allowSupp, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                internal_pass_percent = VALUES(internal_pass_percent),
                external_pass_percent = VALUES(external_pass_percent),
                overall_pass_percent = VALUES(overall_pass_percent),
                grading_scale = VALUES(grading_scale),
                max_grace_marks = VALUES(max_grace_marks),
                allow_supplementary_with_backlogs = VALUES(allow_supplementary_with_backlogs),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            internalPct = request.InternalPassPercent,
            externalPct = request.ExternalPassPercent,
            overallPct = request.OverallPassPercent,
            scale,
            graceMarks = request.MaxGraceMarks,
            allowSupp = request.AllowSupplementaryWithBacklogs ? 1 : 0,
            actorId
        }, cancellationToken: ct));

        return await GetExamPolicyAsync(collegeId, ct);
    }

    public async Task<FeePolicyRecord> GetFeePolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<FeePolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   late_fee_grace_days AS LateFeeGraceDays,
                   late_fee_per_day AS LateFeePerDay,
                   allow_partial_payment AS AllowPartialPayment,
                   receipt_footer_note AS ReceiptFooterNote,
                   updated_at AS UpdatedAt
            FROM college_fee_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new FeePolicyRecord { CollegeId = collegeId };
    }

    public async Task<FeePolicyRecord> SaveFeePolicyAsync(long collegeId, long actorId, FeePolicyUpdateRequest request, CancellationToken ct)
    {
        Require(request.LateFeeGraceDays is >= 0 and <= 90, "Late fee grace days must be between 0 and 90.");
        Require(request.LateFeePerDay is >= 0 and <= 10000, "Late fee per day must be between 0 and 10000.");
        var footer = (request.ReceiptFooterNote ?? string.Empty).Trim();
        Require(footer.Length <= 300, "Receipt footer note must be 300 characters or fewer.");

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_fee_policies
                (college_id, late_fee_grace_days, late_fee_per_day, allow_partial_payment, receipt_footer_note, updated_by, updated_at)
            VALUES
                (@collegeId, @graceDays, @perDay, @allowPartial, @footer, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                late_fee_grace_days = VALUES(late_fee_grace_days),
                late_fee_per_day = VALUES(late_fee_per_day),
                allow_partial_payment = VALUES(allow_partial_payment),
                receipt_footer_note = VALUES(receipt_footer_note),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            graceDays = request.LateFeeGraceDays,
            perDay = decimal.Round(request.LateFeePerDay, 2),
            allowPartial = request.AllowPartialPayment ? 1 : 0,
            footer,
            actorId
        }, cancellationToken: ct));

        return await GetFeePolicyAsync(collegeId, ct);
    }

    public async Task<PromotionPolicyRecord> GetPromotionPolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<PromotionPolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   condonation_min_percent AS CondonationMinPercent,
                   condonation_fee_amount AS CondonationFeeAmount,
                   max_backlogs_for_promotion AS MaxBacklogsForPromotion,
                   min_credits_for_promotion_percent AS MinCreditsForPromotionPercent,
                   detention_mode AS DetentionMode,
                   allow_provisional_promotion AS AllowProvisionalPromotion,
                   updated_at AS UpdatedAt
            FROM college_promotion_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new PromotionPolicyRecord { CollegeId = collegeId };
    }

    public async Task<PromotionPolicyRecord> SavePromotionPolicyAsync(long collegeId, long actorId, PromotionPolicyUpdateRequest request, CancellationToken ct)
    {
        Require(request.CondonationMinPercent is >= 0 and <= 100, "Condonation minimum percentage must be between 0 and 100.");
        Require(request.CondonationFeeAmount is >= 0 and <= 50000, "Condonation fee must be between 0 and 50000.");
        Require(request.MaxBacklogsForPromotion is >= 0 and <= 40, "Max active backlogs must be between 0 and 40.");
        Require(request.MinCreditsForPromotionPercent is >= 0 and <= 100, "Minimum promotion credit percentage must be between 0 and 100.");
        var mode = (request.DetentionMode ?? string.Empty).Trim();
        Require(mode is "Both" or "Attendance" or "Credits", "Choose a valid detention mode.");

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_promotion_policies
                (college_id, condonation_min_percent, condonation_fee_amount, max_backlogs_for_promotion, min_credits_for_promotion_percent, detention_mode, allow_provisional_promotion, updated_by, updated_at)
            VALUES
                (@collegeId, @condMin, @condFee, @maxBacklogs, @minCreditsPct, @mode, @provisional, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                condonation_min_percent = VALUES(condonation_min_percent),
                condonation_fee_amount = VALUES(condonation_fee_amount),
                max_backlogs_for_promotion = VALUES(max_backlogs_for_promotion),
                min_credits_for_promotion_percent = VALUES(min_credits_for_promotion_percent),
                detention_mode = VALUES(detention_mode),
                allow_provisional_promotion = VALUES(allow_provisional_promotion),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            condMin = request.CondonationMinPercent,
            condFee = decimal.Round(request.CondonationFeeAmount, 2),
            maxBacklogs = request.MaxBacklogsForPromotion,
            minCreditsPct = request.MinCreditsForPromotionPercent,
            mode,
            provisional = request.AllowProvisionalPromotion ? 1 : 0,
            actorId
        }, cancellationToken: ct));

        return await GetPromotionPolicyAsync(collegeId, ct);
    }

    public async Task<HallTicketPolicyRecord> GetHallTicketPolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<HallTicketPolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   block_hall_ticket_on_fee_dues AS BlockHallTicketOnFeeDues,
                   allowed_fee_due_grace_amount AS AllowedFeeDueGraceAmount,
                   block_hall_ticket_on_low_attendance AS BlockHallTicketOnLowAttendance,
                   hall_ticket_signatory_title AS HallTicketSignatoryTitle,
                   certificate_signatory_title AS CertificateSignatoryTitle,
                   updated_at AS UpdatedAt
            FROM college_hall_ticket_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new HallTicketPolicyRecord { CollegeId = collegeId };
    }

    public async Task<HallTicketPolicyRecord> SaveHallTicketPolicyAsync(long collegeId, long actorId, HallTicketPolicyUpdateRequest request, CancellationToken ct)
    {
        Require(request.AllowedFeeDueGraceAmount is >= 0 and <= 100000, "Allowed fee due grace amount must be between 0 and 100000.");
        var htSignatory = (request.HallTicketSignatoryTitle ?? string.Empty).Trim();
        var certSignatory = (request.CertificateSignatoryTitle ?? string.Empty).Trim();
        Require(!string.IsNullOrWhiteSpace(htSignatory) && htSignatory.Length <= 100, "Hall ticket signatory title is required (max 100 chars).");
        Require(!string.IsNullOrWhiteSpace(certSignatory) && certSignatory.Length <= 100, "Certificate signatory title is required (max 100 chars).");

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_hall_ticket_policies
                (college_id, block_hall_ticket_on_fee_dues, allowed_fee_due_grace_amount, block_hall_ticket_on_low_attendance, hall_ticket_signatory_title, certificate_signatory_title, updated_by, updated_at)
            VALUES
                (@collegeId, @blockFee, @graceAmt, @blockAtt, @htSignatory, @certSignatory, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                block_hall_ticket_on_fee_dues = VALUES(block_hall_ticket_on_fee_dues),
                allowed_fee_due_grace_amount = VALUES(allowed_fee_due_grace_amount),
                block_hall_ticket_on_low_attendance = VALUES(block_hall_ticket_on_low_attendance),
                hall_ticket_signatory_title = VALUES(hall_ticket_signatory_title),
                certificate_signatory_title = VALUES(certificate_signatory_title),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            blockFee = request.BlockHallTicketOnFeeDues ? 1 : 0,
            graceAmt = decimal.Round(request.AllowedFeeDueGraceAmount, 2),
            blockAtt = request.BlockHallTicketOnLowAttendance ? 1 : 0,
            htSignatory,
            certSignatory,
            actorId
        }, cancellationToken: ct));

        return await GetHallTicketPolicyAsync(collegeId, ct);
    }

    public async Task<NotificationPolicyRecord> GetNotificationPolicyAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<NotificationPolicyRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   enable_attendance_shortage_alerts AS EnableAttendanceShortageAlerts,
                   enable_fee_due_reminders AS EnableFeeDueReminders,
                   enable_exam_result_alerts AS EnableExamResultAlerts,
                   enable_parent_alerts AS EnableParentAlerts,
                   preferred_channel AS PreferredChannel,
                   alert_sender_name AS AlertSenderName,
                   support_contact_email AS SupportContactEmail,
                   updated_at AS UpdatedAt
            FROM college_notification_policies
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));

        return row ?? new NotificationPolicyRecord { CollegeId = collegeId };
    }

    public async Task<NotificationPolicyRecord> SaveNotificationPolicyAsync(long collegeId, long actorId, NotificationPolicyUpdateRequest request, CancellationToken ct)
    {
        var channel = (request.PreferredChannel ?? string.Empty).Trim();
        Require(channel is "Email & SMS" or "Email Only" or "SMS Only", "Choose a valid notification channel.");
        var senderName = (request.AlertSenderName ?? string.Empty).Trim();
        Require(!string.IsNullOrWhiteSpace(senderName) && senderName.Length <= 100, "Alert sender name is required (max 100 chars).");
        var supportEmail = (request.SupportContactEmail ?? string.Empty).Trim();
        Require(supportEmail.Length <= 150, "Support contact email must be 150 characters or fewer.");
        if (!string.IsNullOrEmpty(supportEmail))
        {
            Require(System.Net.Mail.MailAddress.TryCreate(supportEmail, out var parsed) && parsed.Address == supportEmail && supportEmail.Contains('.'), "Enter a valid support contact email address.");
        }

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_notification_policies
                (college_id, enable_attendance_shortage_alerts, enable_fee_due_reminders, enable_exam_result_alerts, enable_parent_alerts, preferred_channel, alert_sender_name, support_contact_email, updated_by, updated_at)
            VALUES
                (@collegeId, @attAlerts, @feeAlerts, @examAlerts, @parentAlerts, @channel, @senderName, @supportEmail, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                enable_attendance_shortage_alerts = VALUES(enable_attendance_shortage_alerts),
                enable_fee_due_reminders = VALUES(enable_fee_due_reminders),
                enable_exam_result_alerts = VALUES(enable_exam_result_alerts),
                enable_parent_alerts = VALUES(enable_parent_alerts),
                preferred_channel = VALUES(preferred_channel),
                alert_sender_name = VALUES(alert_sender_name),
                support_contact_email = VALUES(support_contact_email),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            attAlerts = request.EnableAttendanceShortageAlerts ? 1 : 0,
            feeAlerts = request.EnableFeeDueReminders ? 1 : 0,
            examAlerts = request.EnableExamResultAlerts ? 1 : 0,
            parentAlerts = request.EnableParentAlerts ? 1 : 0,
            channel,
            senderName,
            supportEmail,
            actorId
        }, cancellationToken: ct));

        return await GetNotificationPolicyAsync(collegeId, ct);
    }

    private const string RegulationColumns = """
        regulation_id AS RegulationId,
        college_id AS CollegeId,
        regulation_code AS RegulationCode,
        regulation_name AS RegulationName,
        effective_from_year AS EffectiveFromYear,
        effective_to_year AS EffectiveToYear,
        total_credits AS TotalCredits,
        duration_years AS DurationYears,
        total_semesters AS TotalSemesters,
        min_attendance_percent AS MinAttendancePercent,
        condonation_min_percent AS CondonationMinPercent,
        internal_pass_percent AS InternalPassPercent,
        external_pass_percent AS ExternalPassPercent,
        overall_pass_percent AS OverallPassPercent,
        grading_scale AS GradingScale,
        min_credits_for_promotion_percent AS MinCreditsForPromotionPercent,
        max_backlogs_for_promotion AS MaxBacklogsForPromotion,
        max_supplementary_attempts AS MaxSupplementaryAttempts,
        allow_grace_marks AS AllowGraceMarks,
        max_grace_marks AS MaxGraceMarks,
        is_default AS IsDefault,
        status AS Status,
        description AS Description,
        created_at AS CreatedAt,
        updated_at AS UpdatedAt
        """;

    private static async Task SeedRegulationsForCollegeAsync(MySqlConnection db, long collegeId, CancellationToken ct)
    {
        var count = await db.ExecuteScalarAsync<long>(new CommandDefinition(
            "SELECT COUNT(*) FROM college_regulations WHERE college_id = @collegeId;",
            new { collegeId }, cancellationToken: ct));
        if (count > 0) return;

        await db.ExecuteAsync(new CommandDefinition("""
            INSERT IGNORE INTO college_regulations
            (college_id, regulation_code, regulation_name, effective_from_year, effective_to_year, total_credits, duration_years, total_semesters,
             min_attendance_percent, condonation_min_percent, internal_pass_percent, external_pass_percent, overall_pass_percent, grading_scale,
             min_credits_for_promotion_percent, max_backlogs_for_promotion, max_supplementary_attempts, allow_grace_marks, max_grace_marks,
             is_default, status, description)
            VALUES
            (@collegeId, 'R22', 'B.Tech R22 Academic Regulations', 2022, NULL, 160, 4, 8, 75, 65, 35, 35, 40, '10-Point CGPA', 50, 4, 6, 1, 5, 1, 'Active',
             'Standard 4-year B.Tech regulation (160 credits, 75% attendance eligibility, 65% condonation floor, 50% credit promotion norm).'),
            (@collegeId, 'R20', 'B.Tech R20 Academic Regulations', 2020, 2021, 160, 4, 8, 75, 65, 35, 35, 40, '10-Point CGPA', 50, 4, 6, 1, 5, 0, 'Active',
             'Legacy B.Tech R20 regulation for 2020 and 2021 admitted batches.');
            """, new { collegeId }, cancellationToken: ct));
    }

    public async Task<List<RegulationRecord>> ListRegulationsAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        await SeedRegulationsForCollegeAsync(db, collegeId, ct);
        var rows = await db.QueryAsync<RegulationRecord>(new CommandDefinition($"""
            SELECT {RegulationColumns}
            FROM college_regulations
            WHERE college_id = @collegeId
            ORDER BY is_default DESC, effective_from_year DESC, regulation_code ASC;
            """, new { collegeId }, cancellationToken: ct));
        return rows.ToList();
    }

    public async Task<RegulationRecord> SaveRegulationAsync(long collegeId, long? regulationId, long actorId, RegulationSaveRequest request, CancellationToken ct)
    {
        var code = (request.RegulationCode ?? string.Empty).Trim().ToUpperInvariant();
        Require(Regex.IsMatch(code, @"^[A-Z0-9][A-Z0-9_-]{1,19}$"), "Regulation code must be 2–20 uppercase letters, numbers, hyphens, or underscores (e.g. R22).");
        var name = (request.RegulationName ?? string.Empty).Trim();
        Require(!string.IsNullOrWhiteSpace(name) && name.Length <= 150, "Regulation name is required (max 150 chars).");
        Require(request.EffectiveFromYear is >= 1990 and <= 2100, "Effective From Year must be between 1990 and 2100.");
        Require(!request.EffectiveToYear.HasValue || (request.EffectiveToYear.Value >= request.EffectiveFromYear && request.EffectiveToYear.Value <= 2100),
            "Effective To Year must be on or after Effective From Year.");
        Require(request.TotalCredits is >= 1 and <= 300, "Total Credits must be between 1 and 300.");
        Require(request.DurationYears is >= 1 and <= 8, "Duration (Years) must be between 1 and 8.");
        Require(request.TotalSemesters is >= 1 and <= 16, "Total Semesters must be between 1 and 16.");
        Require(request.MinAttendancePercent is >= 0 and <= 100, "Minimum Attendance (%) must be between 0 and 100.");
        Require(request.CondonationMinPercent is >= 0 and <= 100, "Condonation Minimum Attendance (%) must be between 0 and 100.");
        Require(request.CondonationMinPercent < request.MinAttendancePercent,
            $"Condonation Minimum Attendance ({request.CondonationMinPercent}%) must be below Minimum Attendance ({request.MinAttendancePercent}%).");
        Require(request.InternalPassPercent is >= 0 and <= 100 && request.ExternalPassPercent is >= 0 and <= 100 && request.OverallPassPercent is >= 0 and <= 100,
            "Internal, External, and Overall pass percentages must be between 0 and 100.");
        var scale = (request.GradingScale ?? string.Empty).Trim();
        Require(scale is "10-Point CGPA" or "Percentage" or "4-Point GPA", "Choose a valid grading scale.");
        Require(request.MinCreditsForPromotionPercent is >= 0 and <= 100, "Minimum Credits for Promotion (%) must be between 0 and 100.");
        Require(request.MaxBacklogsForPromotion is >= 0 and <= 40, "Max Backlogs for Promotion must be between 0 and 40.");
        Require(request.MaxSupplementaryAttempts is >= 0 and <= 20, "Max Supplementary Attempts must be between 0 and 20.");
        Require(request.MaxGraceMarks is >= 0 and <= 25, "Max Grace Marks must be between 0 and 25.");
        var status = string.Equals(request.Status, "Inactive", StringComparison.OrdinalIgnoreCase) ? "Inactive" : "Active";
        Require(!(request.IsDefault && status == "Inactive"), "An Inactive regulation cannot be set as the default regulation.");
        var description = (request.Description ?? string.Empty).Trim();
        Require(description.Length <= 500, "Description must be 500 characters or fewer.");
        var graceMarks = request.AllowGraceMarks ? request.MaxGraceMarks : 0;

        await using var db = await OpenAsync(ct);
        await SeedRegulationsForCollegeAsync(db, collegeId, ct);
        await using var tx = await db.BeginTransactionAsync(ct);

        var duplicate = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT regulation_id FROM college_regulations WHERE college_id = @collegeId AND regulation_code = @code AND (@regulationId IS NULL OR regulation_id <> @regulationId) LIMIT 1;",
            new { collegeId, code, regulationId }, tx, cancellationToken: ct));
        Require(duplicate is null, $"Regulation code '{code}' already exists for this college.", "DUPLICATE_REGULATION_CODE", 409);

        if (request.IsDefault)
        {
            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE college_regulations SET is_default = 0 WHERE college_id = @collegeId;",
                new { collegeId }, tx, cancellationToken: ct));
        }

        long savedId;
        if (regulationId.HasValue)
        {
            var affected = await db.ExecuteAsync(new CommandDefinition("""
                UPDATE college_regulations
                SET regulation_code = @code,
                    regulation_name = @name,
                    effective_from_year = @fromYear,
                    effective_to_year = @toYear,
                    total_credits = @totalCredits,
                    duration_years = @durationYears,
                    total_semesters = @totalSemesters,
                    min_attendance_percent = @minAtt,
                    condonation_min_percent = @condMin,
                    internal_pass_percent = @intPass,
                    external_pass_percent = @extPass,
                    overall_pass_percent = @ovrPass,
                    grading_scale = @scale,
                    min_credits_for_promotion_percent = @minCredits,
                    max_backlogs_for_promotion = @maxBacklogs,
                    max_supplementary_attempts = @maxSupp,
                    allow_grace_marks = @allowGrace,
                    max_grace_marks = @graceMarks,
                    is_default = @isDefault,
                    status = @status,
                    description = @description,
                    updated_by = @actorId,
                    updated_at = UTC_TIMESTAMP()
                WHERE college_id = @collegeId AND regulation_id = @regulationId;
                """, new
            {
                collegeId, regulationId = regulationId.Value, code, name,
                fromYear = request.EffectiveFromYear, toYear = request.EffectiveToYear,
                totalCredits = request.TotalCredits, durationYears = request.DurationYears, totalSemesters = request.TotalSemesters,
                minAtt = request.MinAttendancePercent, condMin = request.CondonationMinPercent,
                intPass = request.InternalPassPercent, extPass = request.ExternalPassPercent, ovrPass = request.OverallPassPercent,
                scale, minCredits = request.MinCreditsForPromotionPercent, maxBacklogs = request.MaxBacklogsForPromotion,
                maxSupp = request.MaxSupplementaryAttempts, allowGrace = request.AllowGraceMarks ? 1 : 0, graceMarks,
                isDefault = request.IsDefault ? 1 : 0, status, description, actorId
            }, tx, cancellationToken: ct));
            Require(affected > 0, "Academic regulation not found for this college.", "REGULATION_NOT_FOUND", 404);
            savedId = regulationId.Value;
        }
        else
        {
            savedId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO college_regulations
                    (college_id, regulation_code, regulation_name, effective_from_year, effective_to_year, total_credits, duration_years, total_semesters,
                     min_attendance_percent, condonation_min_percent, internal_pass_percent, external_pass_percent, overall_pass_percent, grading_scale,
                     min_credits_for_promotion_percent, max_backlogs_for_promotion, max_supplementary_attempts, allow_grace_marks, max_grace_marks,
                     is_default, status, description, created_by, updated_by)
                VALUES
                    (@collegeId, @code, @name, @fromYear, @toYear, @totalCredits, @durationYears, @totalSemesters,
                     @minAtt, @condMin, @intPass, @extPass, @ovrPass, @scale,
                     @minCredits, @maxBacklogs, @maxSupp, @allowGrace, @graceMarks,
                     @isDefault, @status, @description, @actorId, @actorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                collegeId, code, name,
                fromYear = request.EffectiveFromYear, toYear = request.EffectiveToYear,
                totalCredits = request.TotalCredits, durationYears = request.DurationYears, totalSemesters = request.TotalSemesters,
                minAtt = request.MinAttendancePercent, condMin = request.CondonationMinPercent,
                intPass = request.InternalPassPercent, extPass = request.ExternalPassPercent, ovrPass = request.OverallPassPercent,
                scale, minCredits = request.MinCreditsForPromotionPercent, maxBacklogs = request.MaxBacklogsForPromotion,
                maxSupp = request.MaxSupplementaryAttempts, allowGrace = request.AllowGraceMarks ? 1 : 0, graceMarks,
                isDefault = request.IsDefault ? 1 : 0, status, description, actorId
            }, tx, cancellationToken: ct));
        }

        await tx.CommitAsync(ct);
        var saved = await db.QuerySingleAsync<RegulationRecord>(new CommandDefinition(
            $"SELECT {RegulationColumns} FROM college_regulations WHERE college_id = @collegeId AND regulation_id = @savedId;",
            new { collegeId, savedId }, cancellationToken: ct));
        return saved;
    }

    public async Task<object> DeleteRegulationAsync(long collegeId, long regulationId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var existing = await db.QuerySingleOrDefaultAsync<RegulationRecord>(new CommandDefinition(
            $"SELECT {RegulationColumns} FROM college_regulations WHERE college_id = @collegeId AND regulation_id = @regulationId;",
            new { collegeId, regulationId }, cancellationToken: ct));
        Require(existing is not null, "Academic regulation not found for this college.", "REGULATION_NOT_FOUND", 404);
        Require(!existing!.IsDefault, "Cannot delete the default regulation. Set another regulation as default first.", "DEFAULT_REGULATION_LOCKED", 409);

        await db.ExecuteAsync(new CommandDefinition(
            "DELETE FROM college_regulations WHERE college_id = @collegeId AND regulation_id = @regulationId;",
            new { collegeId, regulationId }, cancellationToken: ct));
        return new { regulationId, deleted = true };
    }

    public async Task<BrandingRecord> GetBrandingAsync(long collegeId, CancellationToken ct)
    {
        await using var db = await OpenAsync(ct);
        var row = await db.QuerySingleOrDefaultAsync<BrandingRecord>(new CommandDefinition("""
            SELECT college_id AS CollegeId,
                   COALESCE(logo_data_url, '') AS LogoDataUrl,
                   logo_size AS LogoSize,
                   first_line_text AS FirstLineText,
                   first_line_color AS FirstLineColor,
                   first_line_size AS FirstLineSize,
                   first_line_weight AS FirstLineWeight,
                   first_line_align AS FirstLineAlign,
                   second_line_text AS SecondLineText,
                   second_line_color AS SecondLineColor,
                   second_line_size AS SecondLineSize,
                   second_line_weight AS SecondLineWeight,
                   second_line_align AS SecondLineAlign,
                   tagline_text AS TaglineText,
                   tagline_color AS TaglineColor,
                   tagline_size AS TaglineSize,
                   tagline_weight AS TaglineWeight,
                   tagline_align AS TaglineAlign,
                   updated_at AS UpdatedAt
            FROM college_branding
            WHERE college_id = @collegeId;
            """, new { collegeId }, cancellationToken: ct));
        return row ?? new BrandingRecord { CollegeId = collegeId };
    }

    public async Task<BrandingRecord> SaveBrandingAsync(long collegeId, long actorId, BrandingUpdateRequest request, CancellationToken ct)
    {
        var logoSize = Math.Clamp(request.LogoSize, 28, 56);
        var firstSize = Math.Clamp(request.FirstLineSize, 11, 22);
        var secondSize = Math.Clamp(request.SecondLineSize, 9, 16);
        var taglineSize = Math.Clamp(request.TaglineSize, 8, 14);
        var logoDataUrl = request.LogoDataUrl ?? string.Empty;
        Require(logoDataUrl.Length <= 2_000_000, "Branding logo payload is too large (max 2 MB).");
        var firstText = (request.FirstLineText ?? string.Empty).Trim();
        var secondText = (request.SecondLineText ?? "College Administration").Trim();
        var taglineText = (request.TaglineText ?? string.Empty).Trim();
        Require(firstText.Length <= 150 && secondText.Length <= 100 && taglineText.Length <= 100, "Branding text exceeds maximum length.");

        static string Hex(string? value, string fallback) =>
            !string.IsNullOrWhiteSpace(value) && Regex.IsMatch(value.Trim(), @"^#[0-9a-fA-F]{6}$") ? value.Trim() : fallback;
        static string Weight(string? value, string fallback) =>
            value is "400" or "500" or "600" or "700" or "800" ? value : fallback;
        static string Align(string? value, string fallback) =>
            value is "left" or "center" or "right" ? value : fallback;

        await using var db = await OpenAsync(ct);
        await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO college_branding
                (college_id, logo_data_url, logo_size, first_line_text, first_line_color, first_line_size, first_line_weight, first_line_align,
                 second_line_text, second_line_color, second_line_size, second_line_weight, second_line_align,
                 tagline_text, tagline_color, tagline_size, tagline_weight, tagline_align, updated_by, updated_at)
            VALUES
                (@collegeId, @logoDataUrl, @logoSize, @firstText, @firstColor, @firstSize, @firstWeight, @firstAlign,
                 @secondText, @secondColor, @secondSize, @secondWeight, @secondAlign,
                 @taglineText, @taglineColor, @taglineSize, @taglineWeight, @taglineAlign, @actorId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE
                logo_data_url = VALUES(logo_data_url),
                logo_size = VALUES(logo_size),
                first_line_text = VALUES(first_line_text),
                first_line_color = VALUES(first_line_color),
                first_line_size = VALUES(first_line_size),
                first_line_weight = VALUES(first_line_weight),
                first_line_align = VALUES(first_line_align),
                second_line_text = VALUES(second_line_text),
                second_line_color = VALUES(second_line_color),
                second_line_size = VALUES(second_line_size),
                second_line_weight = VALUES(second_line_weight),
                second_line_align = VALUES(second_line_align),
                tagline_text = VALUES(tagline_text),
                tagline_color = VALUES(tagline_color),
                tagline_size = VALUES(tagline_size),
                tagline_weight = VALUES(tagline_weight),
                tagline_align = VALUES(tagline_align),
                updated_by = VALUES(updated_by),
                updated_at = UTC_TIMESTAMP();
            """, new
        {
            collegeId,
            logoDataUrl,
            logoSize,
            firstText,
            firstColor = Hex(request.FirstLineColor, "#111827"),
            firstSize,
            firstWeight = Weight(request.FirstLineWeight, "700"),
            firstAlign = Align(request.FirstLineAlign, "left"),
            secondText,
            secondColor = Hex(request.SecondLineColor, "#4b5563"),
            secondSize,
            secondWeight = Weight(request.SecondLineWeight, "500"),
            secondAlign = Align(request.SecondLineAlign, "left"),
            taglineText,
            taglineColor = Hex(request.TaglineColor, "#6b7280"),
            taglineSize,
            taglineWeight = Weight(request.TaglineWeight, "600"),
            taglineAlign = Align(request.TaglineAlign, "left"),
            actorId
        }, cancellationToken: ct));

        return await GetBrandingAsync(collegeId, ct);
    }
}
