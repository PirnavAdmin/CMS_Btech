using System.Data.Common;
using Dapper;

namespace BTech.Repositories;

/// <summary>
/// Loads authoritative StudentId-scoped roll number, section, and semester snapshots
/// so Approved Admissions, Student Profiles, and Student Access report identical state.
/// </summary>
public static class StudentAcademicSnapshotResolver
{
    public sealed class Snapshot
    {
        public long StudentId { get; init; }
        public long? AdmissionId { get; init; }
        public string? StudentCode { get; init; }
        public string? UserLoginId { get; init; }
        public string? FormDataJson { get; init; }
        public long? SectionId { get; init; }
        public string? SectionName { get; init; }
        public long? SemesterId { get; init; }
        public int? SemesterNumber { get; init; }
        public string? SemesterName { get; init; }
        public string? AdmissionNumber { get; init; }
        public string? RegistrationNumber { get; init; }
        public string? RollNumber { get; set; }
    }

    public sealed class AcademicDetailRow
    {
        public long AcademicId { get; set; }
        public string? RollNumber { get; set; }
        public string? RegistrationNumber { get; set; }
        public string? AdmissionNumber { get; set; }
        public string? Branch { get; set; }
        public string? Section { get; set; }
        public string? AcademicYear { get; set; }
    }

    public sealed class PromotionSemesterRow
    {
        public long StudentId { get; set; }
        public long? ToSemesterId { get; set; }
        public int? ToSemesterNumber { get; set; }
        public string? ToSemesterName { get; set; }
    }

    private sealed class SnapshotQueryRow
    {
        public long StudentId { get; set; }
        public long? AdmissionId { get; set; }
        public string? StudentCode { get; set; }
        public string? UserLoginId { get; set; }
        public string? FormDataJson { get; set; }
        public long? SectionId { get; set; }
        public string? SectionName { get; set; }
        public long? SemesterId { get; set; }
        public int? SemesterNumber { get; set; }
        public string? SemesterName { get; set; }
        public string? AdmissionNumber { get; set; }
        public string? RegistrationNumber { get; set; }
    }

    public static async Task<(Dictionary<string, AcademicDetailRow> ByAdmissionNumber, Dictionary<string, AcademicDetailRow> ByRegistrationNumber)>
        LoadAcademicDetailsAsync(
            DbConnection connection,
            IEnumerable<string?> admissionNumbers,
            IEnumerable<string?> registrationNumbers,
            DbTransaction? transaction = null)
    {
        var byAdm = new Dictionary<string, AcademicDetailRow>(StringComparer.OrdinalIgnoreCase);
        var byReg = new Dictionary<string, AcademicDetailRow>(StringComparer.OrdinalIgnoreCase);

        var admNos = admissionNumbers.Select(x => x?.Trim()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray()!;
        var regNos = registrationNumbers.Select(x => x?.Trim()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray()!;
        if (admNos.Length == 0 && regNos.Length == 0)
            return (byAdm, byReg);

        var detailRows = await connection.QueryAsync<AcademicDetailRow>("""
            SELECT AcademicId, RollNumber, RegistrationNumber, AdmissionNumber, Branch, Section, AcademicYear
            FROM student_academic_details
            WHERE (@hasAdm = 1 AND AdmissionNumber IN @admNos)
               OR (@hasReg = 1 AND RegistrationNumber IN @regNos)
            ORDER BY AcademicId DESC;
            """, new
        {
            hasAdm = admNos.Length > 0 ? 1 : 0,
            admNos = admNos.Length > 0 ? admNos : new[] { string.Empty },
            hasReg = regNos.Length > 0 ? 1 : 0,
            regNos = regNos.Length > 0 ? regNos : new[] { string.Empty }
        }, transaction);

        foreach (var detail in detailRows)
        {
            if (!string.IsNullOrWhiteSpace(detail.AdmissionNumber) && !byAdm.ContainsKey(detail.AdmissionNumber.Trim()))
                byAdm[detail.AdmissionNumber.Trim()] = detail;
            if (!string.IsNullOrWhiteSpace(detail.RegistrationNumber) && !byReg.ContainsKey(detail.RegistrationNumber.Trim()))
                byReg[detail.RegistrationNumber.Trim()] = detail;
        }

        return (byAdm, byReg);
    }

    public static AcademicDetailRow? MatchAcademicDetail(
        IReadOnlyDictionary<string, AcademicDetailRow> byAdmissionNumber,
        IReadOnlyDictionary<string, AcademicDetailRow> byRegistrationNumber,
        string? admissionNumber,
        string? registrationNumber)
    {
        if (!string.IsNullOrWhiteSpace(admissionNumber) && byAdmissionNumber.TryGetValue(admissionNumber.Trim(), out var byAdm))
            return byAdm;
        if (!string.IsNullOrWhiteSpace(registrationNumber) && byRegistrationNumber.TryGetValue(registrationNumber.Trim(), out var byReg))
            return byReg;
        return null;
    }

    public static async Task<Dictionary<long, PromotionSemesterRow>> LoadApprovedPromotionsAsync(
        DbConnection connection,
        IReadOnlyCollection<long> studentIds,
        DbTransaction? transaction = null)
    {
        var result = new Dictionary<long, PromotionSemesterRow>();
        var ids = studentIds.Where(id => id > 0).Distinct().ToArray();
        if (ids.Length == 0)
            return result;

        var rows = await connection.QueryAsync<PromotionSemesterRow>("""
            SELECT p.student_id AS StudentId,
                   COALESCE(p.to_semester_id, sem.semester_id) AS ToSemesterId,
                   COALESCE(p.to_semester, sem.semester_number) AS ToSemesterNumber,
                   sem.semester_name AS ToSemesterName
            FROM student_promotions p
            LEFT JOIN semesters sem
                ON sem.semester_id = p.to_semester_id
            WHERE p.student_id IN @ids
              AND UPPER(TRIM(COALESCE(p.promotion_status, ''))) = 'APPROVED'
            ORDER BY p.promotion_id DESC;
            """, new { ids }, transaction);

        foreach (var row in rows)
        {
            if (!result.ContainsKey(row.StudentId))
                result[row.StudentId] = row;
        }

        return result;
    }

    public static async Task<IReadOnlyList<Snapshot>> LoadSnapshotsAsync(
        DbConnection connection,
        IReadOnlyCollection<long> studentIds,
        IReadOnlyCollection<long> admissionIds,
        DbTransaction? transaction = null)
    {
        var cleanStudentIds = studentIds.Where(id => id > 0).Distinct().ToArray();
        var cleanAdmissionIds = admissionIds.Where(id => id > 0).Distinct().ToArray();
        if (cleanStudentIds.Length == 0 && cleanAdmissionIds.Length == 0)
            return Array.Empty<Snapshot>();

        var rows = (await connection.QueryAsync<SnapshotQueryRow>("""
            SELECT s.student_id AS StudentId,
                   s.admission_id AS AdmissionId,
                   s.student_code AS StudentCode,
                   u.employee_user_id AS UserLoginId,
                   spfd.form_data AS FormDataJson,
                   sec.section_id AS SectionId,
                   sec.section_name AS SectionName,
                   COALESCE(sec.semester_id, sem.semester_id) AS SemesterId,
                   COALESCE(sec.semester, sem.semester_number) AS SemesterNumber,
                   sem.semester_name AS SemesterName,
                   sa.AdmissionNo AS AdmissionNumber,
                   sa.RegistrationNo AS RegistrationNumber
            FROM students s
            LEFT JOIN studentadmissions sa
                ON sa.AdmissionId = s.admission_id
            LEFT JOIN users u
                ON u.user_id = s.user_id
               AND u.deleted_at IS NULL
            LEFT JOIN student_profile_form_data spfd
                ON spfd.student_id = s.student_id
            LEFT JOIN student_section_assignments ssa
                ON ssa.student_section_assignment_id = (
                    SELECT MAX(ssa2.student_section_assignment_id)
                    FROM student_section_assignments ssa2
                    WHERE ssa2.student_id = s.student_id
                      AND (ssa2.academic_year_id = COALESCE(s.academic_year_id, sa.AcademicYearId)
                           OR COALESCE(s.academic_year_id, sa.AcademicYearId) IS NULL)
                      AND ssa2.status = 1
                      AND ssa2.removed_at IS NULL
                )
            LEFT JOIN sections sec
                ON sec.section_id = COALESCE(ssa.section_id, sa.SectionId)
               AND sec.deleted_at IS NULL
            LEFT JOIN semesters sem
                ON sem.semester_id = sec.semester_id
            WHERE s.deleted_at IS NULL
              AND ((@hasStudents = 1 AND s.student_id IN @cleanStudentIds)
                OR (@hasAdmissions = 1 AND s.admission_id IN @cleanAdmissionIds))
            ORDER BY s.student_id DESC;
            """, new
        {
            hasStudents = cleanStudentIds.Length > 0 ? 1 : 0,
            cleanStudentIds = cleanStudentIds.Length > 0 ? cleanStudentIds : new[] { -1L },
            hasAdmissions = cleanAdmissionIds.Length > 0 ? 1 : 0,
            cleanAdmissionIds = cleanAdmissionIds.Length > 0 ? cleanAdmissionIds : new[] { -1L }
        }, transaction)).ToList();

        if (rows.Count == 0)
            return Array.Empty<Snapshot>();

        var resolvedStudentIds = rows.Select(r => r.StudentId).Distinct().ToArray();
        var promotions = await LoadApprovedPromotionsAsync(connection, resolvedStudentIds, transaction);
        var (byAdm, byReg) = await LoadAcademicDetailsAsync(
            connection,
            rows.Select(r => r.AdmissionNumber),
            rows.Select(r => r.RegistrationNumber),
            transaction);

        var snapshots = new List<Snapshot>(rows.Count);
        foreach (var row in rows)
        {
            promotions.TryGetValue(row.StudentId, out var promo);
            var detail = MatchAcademicDetail(byAdm, byReg, row.AdmissionNumber, row.RegistrationNumber);

            var semesterNumber = row.SemesterNumber ?? promo?.ToSemesterNumber;
            var semesterId = row.SemesterId ?? promo?.ToSemesterId;
            var semesterName = !string.IsNullOrWhiteSpace(row.SemesterName)
                ? row.SemesterName
                : !string.IsNullOrWhiteSpace(promo?.ToSemesterName)
                    ? promo.ToSemesterName
                    : (semesterNumber is > 0 ? $"Semester {semesterNumber}" : null);

            var rollNumber = StudentRollNumberResolver.ResolveRollNumber(
                row.StudentCode,
                row.FormDataJson,
                row.UserLoginId,
                detail?.RollNumber,
                row.AdmissionNumber,
                row.RegistrationNumber);

            snapshots.Add(new Snapshot
            {
                StudentId = row.StudentId,
                AdmissionId = row.AdmissionId,
                StudentCode = row.StudentCode,
                UserLoginId = row.UserLoginId,
                FormDataJson = row.FormDataJson,
                SectionId = row.SectionId,
                SectionName = string.IsNullOrWhiteSpace(row.SectionName) ? null : row.SectionName.Trim(),
                SemesterId = semesterId,
                SemesterNumber = semesterNumber,
                SemesterName = semesterName,
                AdmissionNumber = row.AdmissionNumber,
                RegistrationNumber = row.RegistrationNumber,
                RollNumber = rollNumber
            });
        }

        return snapshots;
    }
}
