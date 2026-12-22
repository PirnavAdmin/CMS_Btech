using System.Data;
using System.Data.Common;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Dapper;

namespace BTech.Repositories;

/// <summary>
/// Resolves a student's allocated roll number across StudentId-scoped records
/// without mistaking admission, registration, or internal identifiers for a roll number.
/// </summary>
public static partial class StudentRollNumberResolver
{
    [GeneratedRegex(@"^(USR|SYS_)?[0-9a-fA-F]{16,}$", RegexOptions.IgnoreCase)]
    private static partial Regex InternalHexRegex();

    [GeneratedRegex(@"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}", RegexOptions.IgnoreCase)]
    private static partial Regex GuidPrefixRegex();

    [GeneratedRegex(@"^(ADM|REG|APP)[-_]?\d", RegexOptions.IgnoreCase)]
    private static partial Regex AdmissionOrRegistrationRegex();

    [GeneratedRegex(@"^STU[-_]?\d+$", RegexOptions.IgnoreCase)]
    private static partial Regex GenericStudentCodeRegex();

    [GeneratedRegex(@"\b(?:20)?(\d{2})\b")]
    private static partial Regex YearTokenRegex();

    [GeneratedRegex(@"\b(mech|mechanical|me)\b", RegexOptions.IgnoreCase)]
    private static partial Regex MechBranchRegex();

    [GeneratedRegex(@"\b(civil|concrete?|construction|ce|cve)\b", RegexOptions.IgnoreCase)]
    private static partial Regex CivilBranchRegex();

    [GeneratedRegex(@"\b(cs|cse)\b", RegexOptions.IgnoreCase)]
    private static partial Regex CseBranchRegex();

    [GeneratedRegex(@"\b(it)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ItBranchRegex();

    public static bool IsAdmissionOrInternalCode(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return true;
        var trimmed = value.Trim();
        if (InternalHexRegex().IsMatch(trimmed) || GuidPrefixRegex().IsMatch(trimmed))
            return true;
        return AdmissionOrRegistrationRegex().IsMatch(trimmed);
    }

    public static bool IsGenericStudentCode(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        return GenericStudentCodeRegex().IsMatch(value.Trim());
    }

    public static string? NormalizeAllocatedRollNumber(
        string? candidate,
        string? admissionNumber = null,
        string? registrationNumber = null)
    {
        if (string.IsNullOrWhiteSpace(candidate)) return null;
        var trimmed = candidate.Trim();

        if (!string.IsNullOrWhiteSpace(admissionNumber)
            && trimmed.Equals(admissionNumber.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(registrationNumber)
            && trimmed.Equals(registrationNumber.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return IsAdmissionOrInternalCode(trimmed) ? null : trimmed;
    }

    public static string? ExtractFromFormDataJson(
        string? formDataJson,
        string? admissionNumber = null,
        string? registrationNumber = null)
    {
        if (string.IsNullOrWhiteSpace(formDataJson)) return null;

        try
        {
            using var doc = JsonDocument.Parse(formDataJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return null;
            var root = doc.RootElement;

            foreach (var section in new[] { "academic", "academicInformation", "academicDetails" })
            {
                if (TryGetObjectProperty(root, section, out var nested))
                {
                    var fromNested = FirstValidRoll(nested, admissionNumber, registrationNumber, "rollNumber", "rollNo");
                    if (fromNested is not null) return fromNested;
                }
            }

            return FirstValidRoll(root, admissionNumber, registrationNumber, "rollNumber", "rollNo", "studentRollNumber");
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static string? ResolveRollNumber(
        string? studentCode,
        string? formDataJson,
        string? userLoginId,
        string? academicDetailRollNumber,
        string? admissionNumber = null,
        string? registrationNumber = null)
    {
        var normalizedStudentCode = NormalizeAllocatedRollNumber(studentCode, admissionNumber, registrationNumber);
        if (normalizedStudentCode is not null && !IsGenericStudentCode(normalizedStudentCode))
            return normalizedStudentCode;

        var fromForm = ExtractFromFormDataJson(formDataJson, admissionNumber, registrationNumber);
        if (fromForm is not null)
            return fromForm;

        var fromUser = NormalizeAllocatedRollNumber(userLoginId, admissionNumber, registrationNumber);
        if (fromUser is not null && !IsGenericStudentCode(fromUser))
            return fromUser;

        var fromAcademicDetail = NormalizeAllocatedRollNumber(academicDetailRollNumber, admissionNumber, registrationNumber);
        if (fromAcademicDetail is not null)
            return fromAcademicDetail;

        return normalizedStudentCode ?? fromUser;
    }

    public static string BuildAutomaticRollPrefix(
        string? academicYearName,
        string? collegeName,
        string? collegeCode,
        string? branchName,
        string? branchCode)
    {
        var yearMatch = YearTokenRegex().Match(academicYearName ?? string.Empty);
        var yr = yearMatch.Success ? yearMatch.Groups[1].Value : DateTime.UtcNow.ToString("yy");

        var coll = "REC";
        if (!string.IsNullOrWhiteSpace(collegeName))
        {
            var initials = string.Concat(collegeName
                .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
                .Select(w => char.ToUpperInvariant(w[0]))
                .Where(char.IsLetterOrDigit));
            if (initials.Length is >= 2 and <= 4)
                coll = initials;
        }
        if (coll == "REC" && string.IsNullOrWhiteSpace(collegeName) && !string.IsNullOrWhiteSpace(collegeCode))
        {
            var cleanedCode = string.Concat(collegeCode.Where(char.IsLetterOrDigit)).ToUpperInvariant();
            if (cleanedCode.Length is >= 2 and <= 4)
                coll = cleanedCode;
        }

        var b = $"{branchName} {branchCode}".Trim().ToLowerInvariant();
        var bCode = "05";
        if (b.Contains("ai") && (b.Contains("ds") || b.Contains("data"))) bCode = "54";
        else if (b.Contains("ai") && (b.Contains("ml") || b.Contains("machine"))) bCode = "61";
        else if (b.Contains("comp") || CseBranchRegex().IsMatch(b)) bCode = "05";
        else if (b.Contains("ece") || b.Contains("communicat")) bCode = "04";
        else if (b.Contains("eee") || b.Contains("electrical")) bCode = "02";
        else if (b.Contains("information tech") || ItBranchRegex().IsMatch(b)) bCode = "12";
        else if (b.Contains("concret") || CivilBranchRegex().IsMatch(b)) bCode = "01";
        else if (MechBranchRegex().IsMatch(b)) bCode = "03";

        return $"{yr}{coll}{bCode}";
    }

    public static string? LockRollNumberInFormJson(string? formDataJson, string? authoritativeRollNumber)
    {
        if (string.IsNullOrWhiteSpace(formDataJson))
            return formDataJson;

        try
        {
            var node = JsonNode.Parse(formDataJson);
            if (node is not JsonObject root)
                return formDataJson;

            var valueToStore = string.IsNullOrWhiteSpace(authoritativeRollNumber)
                ? string.Empty
                : authoritativeRollNumber.Trim();

            if (root["rollNumber"] is not null || !string.IsNullOrEmpty(valueToStore))
                root["rollNumber"] = valueToStore;

            if (root["academic"] is JsonObject academicObj)
                academicObj["rollNumber"] = valueToStore;

            return root.ToJsonString();
        }
        catch (JsonException)
        {
            return formDataJson;
        }
    }

    public static async Task<string?> GetAuthoritativeRollNumberAsync(
        DbConnection connection,
        long studentId,
        long collegeId,
        DbTransaction? transaction = null)
    {
        var row = await connection.QuerySingleOrDefaultAsync<AutoRollCandidateRow>("""
            SELECT s.student_id AS StudentId,
                   s.college_id AS CollegeId,
                   s.admission_id AS AdmissionId,
                   s.student_code AS StudentCode,
                   s.user_id AS UserId,
                   u.employee_user_id AS UserLoginId,
                   sa.AdmissionNo AS AdmissionNumber,
                   sa.RegistrationNo AS RegistrationNumber,
                   spfd.form_data AS FormDataJson
            FROM students s
            LEFT JOIN studentadmissions sa ON sa.AdmissionId = s.admission_id
            LEFT JOIN users u ON u.user_id = s.user_id AND u.deleted_at IS NULL
            LEFT JOIN student_profile_form_data spfd ON spfd.student_id = s.student_id
            WHERE s.student_id = @studentId
              AND s.college_id = @collegeId
              AND s.deleted_at IS NULL
            LIMIT 1;
            """, new { studentId, collegeId }, transaction);

        if (row is null)
            return null;

        var (byAdm, byReg) = await StudentAcademicSnapshotResolver.LoadAcademicDetailsAsync(
            connection,
            new[] { row.AdmissionNumber },
            new[] { row.RegistrationNumber });
        var detail = StudentAcademicSnapshotResolver.MatchAcademicDetail(
            byAdm, byReg, row.AdmissionNumber, row.RegistrationNumber);

        return ResolveRollNumber(
            row.StudentCode,
            row.FormDataJson,
            row.UserLoginId,
            detail?.RollNumber,
            row.AdmissionNumber,
            row.RegistrationNumber);
    }

    public static async Task<int> EnsureAutomaticRollNumbersAsync(
        DbConnection connection,
        long? collegeId = null,
        long? actorUserId = null)
    {
        if (connection.State != ConnectionState.Open)
            await connection.OpenAsync();

        var lockName = $"cms_auto_roll_{connection.Database}_{collegeId ?? 0}";
        var lockAcquired = await connection.ExecuteScalarAsync<int?>(
            "SELECT GET_LOCK(@lockName, 10);", new { lockName });
        if (lockAcquired != 1)
            throw new InvalidOperationException("Could not acquire automatic roll allocation lock; please retry.");

        try
        {
            var candidates = (await connection.QueryAsync<AutoRollCandidateRow>("""
                SELECT s.student_id AS StudentId,
                       s.college_id AS CollegeId,
                       s.admission_id AS AdmissionId,
                       s.student_code AS StudentCode,
                       s.user_id AS UserId,
                       u.employee_user_id AS UserLoginId,
                       sa.AdmissionNo AS AdmissionNumber,
                       sa.RegistrationNo AS RegistrationNumber,
                       spfd.form_data AS FormDataJson,
                       COALESCE(c.college_name, '') AS CollegeName,
                       COALESCE(c.college_code, '') AS CollegeCode,
                       COALESCE(b.branch_name, b_sa.branch_name, '') AS BranchName,
                       COALESCE(b.branch_code, b_sa.branch_code, '') AS BranchCode,
                       COALESCE(ay.academic_year_name, ay_sa.academic_year_name, '') AS AcademicYearName
                FROM students s
                INNER JOIN studentadmissions sa ON sa.AdmissionId = s.admission_id
                LEFT JOIN student_profiles sp ON sp.StudentId = s.student_id AND sp.IsDeleted = 0
                LEFT JOIN users u ON u.user_id = s.user_id AND u.deleted_at IS NULL
                LEFT JOIN student_profile_form_data spfd ON spfd.student_id = s.student_id
                LEFT JOIN colleges c ON c.college_id = s.college_id AND c.deleted_at IS NULL
                LEFT JOIN branches b ON b.branch_id = s.branch_id AND b.deleted_at IS NULL
                LEFT JOIN branches b_sa ON b_sa.branch_id = sa.AcademicBranchId AND b_sa.deleted_at IS NULL
                LEFT JOIN academicyears ay ON ay.academic_year_id = s.academic_year_id AND ay.deleted_at IS NULL
                LEFT JOIN academicyears ay_sa ON ay_sa.academic_year_id = sa.AcademicYearId AND ay_sa.deleted_at IS NULL
                WHERE (@collegeId IS NULL OR @collegeId = 0 OR s.college_id = @collegeId)
                  AND s.deleted_at IS NULL
                  AND s.status = 1
                  AND sa.IsDeleted = 0
                  AND sa.IsActive = 1
                  AND sa.IsRejected = 0
                  AND UPPER(TRIM(COALESCE(NULLIF(sa.AdmissionStatus, ''), sa.Status, ''))) = 'APPROVED'
                  AND (sp.StudentProfileId IS NULL OR (sp.IsActive = 1 AND UPPER(TRIM(COALESCE(sp.ProfileStatus, ''))) NOT IN ('INACTIVE', 'SUSPENDED')))
                  AND (s.user_id IS NULL OR NOT EXISTS (
                      SELECT 1 FROM employee_profiles ep
                      WHERE ep.user_id = s.user_id
                        AND ep.deleted_at IS NULL
                        AND ep.status = 1
                  ))
                ORDER BY s.college_id ASC, s.student_id ASC;
                """, new { collegeId })).ToList();

            if (candidates.Count == 0)
                return 0;

            var (academicByAdm, academicByReg) = await StudentAcademicSnapshotResolver.LoadAcademicDetailsAsync(
                connection,
                candidates.Select(c => c.AdmissionNumber),
                candidates.Select(c => c.RegistrationNumber));

            var usedCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using (var existingReader = await connection.QueryMultipleAsync("""
                SELECT student_code FROM students WHERE student_code IS NOT NULL AND TRIM(student_code) <> '';
                SELECT employee_user_id FROM users WHERE deleted_at IS NULL AND employee_user_id IS NOT NULL AND TRIM(employee_user_id) <> '';
                SELECT RollNumber FROM student_academic_details WHERE RollNumber IS NOT NULL AND TRIM(RollNumber) <> '';
                """))
            {
                foreach (var val in await existingReader.ReadAsync<string>())
                    usedCodes.Add(val.Trim());
                foreach (var val in await existingReader.ReadAsync<string>())
                    usedCodes.Add(val.Trim());
                foreach (var val in await existingReader.ReadAsync<string>())
                    usedCodes.Add(val.Trim());
            }

            var pending = new List<AutoRollCandidateRow>();
            foreach (var row in candidates)
            {
                var detail = StudentAcademicSnapshotResolver.MatchAcademicDetail(
                    academicByAdm, academicByReg, row.AdmissionNumber, row.RegistrationNumber);
                var resolved = ResolveRollNumber(
                    row.StudentCode,
                    row.FormDataJson,
                    row.UserLoginId,
                    detail?.RollNumber,
                    row.AdmissionNumber,
                    row.RegistrationNumber);
                if (!string.IsNullOrWhiteSpace(resolved))
                {
                    usedCodes.Add(resolved.Trim());
                }
                else
                {
                    pending.Add(row);
                }
            }

            if (pending.Count == 0)
                return 0;

            await using var tx = await connection.BeginTransactionAsync();
            var assignedCount = 0;

            foreach (var row in pending)
            {
                var prefix = BuildAutomaticRollPrefix(
                    row.AcademicYearName,
                    row.CollegeName,
                    row.CollegeCode,
                    row.BranchName,
                    row.BranchCode);

                var maxSeq = FindMaxNumericSuffix(usedCodes, prefix);
                var seq = maxSeq + 1;
                string allocatedRoll;
                do
                {
                    allocatedRoll = $"{prefix}{seq:D2}";
                    seq++;
                } while (usedCodes.Contains(allocatedRoll));
                usedCodes.Add(allocatedRoll);

                await connection.ExecuteAsync("""
                    UPDATE students
                    SET student_code = @allocatedRoll,
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = COALESCE(@actorUserId, updated_by)
                    WHERE student_id = @studentId
                      AND college_id = @collegeId
                      AND deleted_at IS NULL;
                    """, new { allocatedRoll, actorUserId, studentId = row.StudentId, collegeId = row.CollegeId }, tx);

                var admKey = row.AdmissionNumber?.Trim() ?? string.Empty;
                var regKey = row.RegistrationNumber?.Trim() ?? string.Empty;
                if (!string.IsNullOrWhiteSpace(admKey) || !string.IsNullOrWhiteSpace(regKey))
                {
                    await connection.ExecuteAsync("""
                        UPDATE student_academic_details
                        SET RollNumber = @allocatedRoll
                        WHERE (@admKey <> '' AND AdmissionNumber = @admKey)
                           OR (@regKey <> '' AND RegistrationNumber = @regKey);
                        """, new { allocatedRoll, admKey, regKey }, tx);
                }

                if (!string.IsNullOrWhiteSpace(row.FormDataJson))
                {
                    var updatedFormJson = LockRollNumberInFormJson(row.FormDataJson, allocatedRoll);
                    await connection.ExecuteAsync("""
                        UPDATE student_profile_form_data
                        SET form_data = @updatedFormJson
                        WHERE student_id = @studentId;
                        """, new { updatedFormJson, studentId = row.StudentId }, tx);
                }

                assignedCount++;
            }

            await tx.CommitAsync();
            return assignedCount;
        }
        finally
        {
            if (lockAcquired == 1)
            {
                await connection.ExecuteScalarAsync<int?>(
                    "SELECT RELEASE_LOCK(@lockName);", new { lockName });
            }
        }
    }

    private static int FindMaxNumericSuffix(IEnumerable<string> codes, string prefix)
    {
        var max = 0;
        foreach (var code in codes)
        {
            if (!code.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
            var suffix = code[prefix.Length..];
            if (int.TryParse(suffix, out var value) && value > max) max = value;
        }
        return max;
    }

    private sealed class AutoRollCandidateRow
    {
        public long StudentId { get; set; }
        public long CollegeId { get; set; }
        public long? AdmissionId { get; set; }
        public string? StudentCode { get; set; }
        public long? UserId { get; set; }
        public string? UserLoginId { get; set; }
        public string? AdmissionNumber { get; set; }
        public string? RegistrationNumber { get; set; }
        public string? FormDataJson { get; set; }
        public string? CollegeName { get; set; }
        public string? CollegeCode { get; set; }
        public string? BranchName { get; set; }
        public string? BranchCode { get; set; }
        public string? AcademicYearName { get; set; }
    }

    private static string? FirstValidRoll(
        JsonElement obj,
        string? admissionNumber,
        string? registrationNumber,
        params string[] propertyNames)
    {
        foreach (var name in propertyNames)
        {
            if (TryGetPropertyCaseInsensitive(obj, name, out var prop) && prop.ValueKind == JsonValueKind.String)
            {
                var normalized = NormalizeAllocatedRollNumber(prop.GetString(), admissionNumber, registrationNumber);
                if (normalized is not null) return normalized;
            }
        }
        return null;
    }

    private static bool TryGetObjectProperty(JsonElement obj, string name, out JsonElement value)
    {
        if (TryGetPropertyCaseInsensitive(obj, name, out value) && value.ValueKind == JsonValueKind.Object)
            return true;
        value = default;
        return false;
    }

    private static bool TryGetPropertyCaseInsensitive(JsonElement obj, string name, out JsonElement value)
    {
        if (obj.TryGetProperty(name, out value))
            return true;

        foreach (var prop in obj.EnumerateObject())
        {
            if (prop.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
            {
                value = prop.Value;
                return true;
            }
        }

        value = default;
        return false;
    }
}
