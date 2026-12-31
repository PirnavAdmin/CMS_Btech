using System.Collections.Concurrent;
using System.Data;
using System.Data.Common;
using System.Text.RegularExpressions;
using Dapper;

namespace BTech.Settings;

/// <summary>
/// Resolves batch-matched academic regulation codes from college_regulations and keeps
/// students.regulation_code synchronized across admissions, profiles, and promotions.
/// </summary>
public static class StudentRegulationHelper
{
    private static readonly ConcurrentDictionary<string, bool> EnsuredDatabases = new(StringComparer.OrdinalIgnoreCase);

    public static async Task EnsureStudentsRegulationColumnAsync(
        DbConnection db,
        DbTransaction? tx = null,
        CancellationToken ct = default)
    {
        if (db.State != ConnectionState.Open)
            await db.OpenAsync(ct);

        var dbName = db.Database;
        if (!string.IsNullOrWhiteSpace(dbName) && EnsuredDatabases.ContainsKey(dbName))
            return;

        await db.ExecuteAsync(new CommandDefinition("""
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
            """, transaction: tx, cancellationToken: ct));

        var hasColumn = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT COUNT(*)
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'students'
              AND COLUMN_NAME = 'regulation_code';
            """, transaction: tx, cancellationToken: ct));

        if (hasColumn == 0)
        {
            await db.ExecuteAsync(new CommandDefinition(
                "ALTER TABLE students ADD COLUMN regulation_code VARCHAR(30) NULL;",
                transaction: tx, cancellationToken: ct));
        }

        if (!string.IsNullOrWhiteSpace(dbName))
            EnsuredDatabases[dbName] = true;
    }

    public static int? ExtractStartYear(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        var match = Regex.Match(text, @"\b(20\d{2})\b");
        return match.Success && int.TryParse(match.Groups[1].Value, out var year) ? year : null;
    }

    public static async Task<string?> ResolveRegulationCodeAsync(
        DbConnection db,
        DbTransaction? tx,
        long collegeId,
        string? requestedCode,
        string? batch,
        long? academicYearId,
        DateTime? admissionDate,
        CancellationToken ct = default)
    {
        await EnsureStudentsRegulationColumnAsync(db, tx, ct);
        if (collegeId <= 0)
            return string.IsNullOrWhiteSpace(requestedCode) ? null : requestedCode.Trim();

        var regs = (await db.QueryAsync<(string RegulationCode, int EffectiveFromYear, int? EffectiveToYear, bool IsDefault, string Status)>(
            new CommandDefinition("""
                SELECT regulation_code AS RegulationCode,
                       effective_from_year AS EffectiveFromYear,
                       effective_to_year AS EffectiveToYear,
                       is_default AS IsDefault,
                       status AS Status
                FROM college_regulations
                WHERE college_id = @collegeId
                ORDER BY effective_from_year DESC, is_default DESC, regulation_id DESC;
                """, new { collegeId }, transaction: tx, cancellationToken: ct))).ToList();

        if (regs.Count == 0)
        {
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
                """, new { collegeId }, transaction: tx, cancellationToken: ct));

            regs = (await db.QueryAsync<(string RegulationCode, int EffectiveFromYear, int? EffectiveToYear, bool IsDefault, string Status)>(
                new CommandDefinition("""
                    SELECT regulation_code AS RegulationCode,
                           effective_from_year AS EffectiveFromYear,
                           effective_to_year AS EffectiveToYear,
                           is_default AS IsDefault,
                           status AS Status
                    FROM college_regulations
                    WHERE college_id = @collegeId
                    ORDER BY effective_from_year DESC, is_default DESC, regulation_id DESC;
                    """, new { collegeId }, transaction: tx, cancellationToken: ct))).ToList();
        }

        if (!string.IsNullOrWhiteSpace(requestedCode))
        {
            var trimmed = requestedCode.Trim();
            var matched = regs.FirstOrDefault(r => string.Equals(r.RegulationCode, trimmed, StringComparison.OrdinalIgnoreCase));
            return string.IsNullOrEmpty(matched.RegulationCode) ? trimmed : matched.RegulationCode;
        }

        var batchYear = ExtractStartYear(batch);
        if (!batchYear.HasValue && academicYearId is > 0)
        {
            var ay = await db.QuerySingleOrDefaultAsync<(string? YearName, DateTime? StartDate)>(
                new CommandDefinition("""
                    SELECT academic_year_name AS YearName, start_date AS StartDate
                    FROM academicyears
                    WHERE academic_year_id = @academicYearId
                    LIMIT 1;
                    """, new { academicYearId }, transaction: tx, cancellationToken: ct));
            batchYear = ExtractStartYear(ay.YearName) ?? ay.StartDate?.Year;
        }

        batchYear ??= admissionDate?.Year ?? DateTime.UtcNow.Year;

        var active = regs.Where(r => string.Equals(r.Status, "Active", StringComparison.OrdinalIgnoreCase)).ToList();
        if (active.Count == 0) active = regs;

        var byYear = active
            .Where(r => r.EffectiveFromYear <= batchYear.Value && (!r.EffectiveToYear.HasValue || batchYear.Value <= r.EffectiveToYear.Value))
            .OrderByDescending(r => r.EffectiveFromYear)
            .ThenByDescending(r => r.IsDefault)
            .FirstOrDefault();

        if (!string.IsNullOrEmpty(byYear.RegulationCode))
            return byYear.RegulationCode;

        var def = active.FirstOrDefault(r => r.IsDefault);
        return !string.IsNullOrEmpty(def.RegulationCode)
            ? def.RegulationCode
            : active.FirstOrDefault().RegulationCode;
    }
}
