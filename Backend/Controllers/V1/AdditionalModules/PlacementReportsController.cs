using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1.AdditionalModules;

[ApiController, Authorize, Route("api/v1/placements/reports")]
public sealed class PlacementReportsController : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(
        CancellationToken ct,
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null)
    {
        var scope = CollegeDataScope.Resolve(HttpContext, collegeId);
        await using var c = new MySqlConnection(
            HttpContext.RequestServices
                .GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>()
                .GetConnectionString());

        var summary = await c.QuerySingleAsync<dynamic>(new CommandDefinition("""
            SELECT
                (SELECT COUNT(*) FROM companies
                 WHERE deleted_at IS NULL AND (@scope IS NULL OR college_id=@scope)) AS registeredCompanies,
                (SELECT COUNT(*) FROM companies
                 WHERE deleted_at IS NULL AND status=1 AND (@scope IS NULL OR college_id=@scope)) AS activeCompanies,
                (SELECT COUNT(*) FROM placement_drives d
                 WHERE d.deleted_at IS NULL AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)) AS totalDrives,
                (SELECT COUNT(*) FROM placement_drives d
                 WHERE d.deleted_at IS NULL AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND d.drive_status IN ('PUBLISHED','REGISTRATION_OPEN','REGISTRATION_CLOSED','ONGOING')) AS openDrives,
                (SELECT COUNT(*) FROM placement_drives d
                 WHERE d.deleted_at IS NULL AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND d.drive_status='COMPLETED') AS completedDrives,
                (SELECT COUNT(*) FROM placement_drives d
                 WHERE d.deleted_at IS NULL AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND d.drive_status='DRAFT') AS draftDrives,
                (SELECT COUNT(*) FROM placement_applications a
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)) AS totalApplications,
                (SELECT COUNT(*) FROM placement_applications a
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND a.application_status IN ('APPLIED','UNDER_REVIEW')) AS pendingApplications,
                (SELECT COUNT(*) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND s.offer_status='ISSUED') AS pendingOffers,
                (SELECT COUNT(*) FROM placement_applications a
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND a.application_status IN ('SHORTLISTED','INTERVIEW_SCHEDULED','IN_PROGRESS','SELECTED')) AS shortlistedCount,
                (SELECT COUNT(*) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED') AS selectedCount,
                (SELECT COUNT(*) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND s.offer_status IN ('ISSUED','ACCEPTED')) AS offersIssued,
                (SELECT COUNT(*) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND s.offer_status='ACCEPTED') AS offersAccepted,
                (SELECT COUNT(*) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.joined_at IS NOT NULL) AS joinedCount,
                (SELECT MAX(s.offered_ctc) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND COALESCE(s.offer_status,'NOT_ISSUED') NOT IN ('DECLINED','EXPIRED','REVOKED')
                   AND s.offered_ctc > 0) AS highestCtc,
                (SELECT ROUND(AVG(s.offered_ctc), 2) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND COALESCE(s.offer_status,'NOT_ISSUED') NOT IN ('DECLINED','EXPIRED','REVOKED')
                   AND s.offered_ctc > 0) AS averageCtc,
                (SELECT MIN(s.offered_ctc) FROM placement_selections s
                 JOIN placement_applications a ON a.application_id=s.application_id
                 JOIN placement_drives d ON d.drive_id=a.drive_id
                 WHERE s.deleted_at IS NULL AND a.deleted_at IS NULL AND d.deleted_at IS NULL
                   AND (@scope IS NULL OR d.college_id=@scope)
                   AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
                   AND s.selection_status='SELECTED' AND COALESCE(s.offer_status,'NOT_ISSUED') NOT IN ('DECLINED','EXPIRED','REVOKED')
                   AND s.offered_ctc > 0) AS lowestCtc
            """, new { scope, academicYearId }, cancellationToken: ct));

        var companyWise = (await c.QueryAsync<dynamic>(new CommandDefinition("""
            SELECT
                co.company_id AS companyId,
                co.company_name AS companyName,
                co.industry AS industry,
                COUNT(DISTINCT d.drive_id) AS drivesCount,
                COUNT(DISTINCT a.application_id) AS applicationsCount,
                COUNT(DISTINCT CASE WHEN s.selection_status='SELECTED' THEN s.selection_id END) AS selectedCount,
                COUNT(DISTINCT CASE WHEN s.joined_at IS NOT NULL THEN s.selection_id END) AS joinedCount,
                MAX(CASE WHEN s.selection_status='SELECTED' AND s.offered_ctc > 0 THEN s.offered_ctc END) AS highestCtc
            FROM companies co
            LEFT JOIN placement_drives d ON d.company_id=co.company_id AND d.deleted_at IS NULL
                AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
            LEFT JOIN placement_applications a ON a.drive_id=d.drive_id AND a.deleted_at IS NULL
            LEFT JOIN placement_selections s ON s.application_id=a.application_id AND s.deleted_at IS NULL
            WHERE co.deleted_at IS NULL AND (@scope IS NULL OR co.college_id=@scope)
            GROUP BY co.company_id, co.company_name, co.industry
            ORDER BY selectedCount DESC, drivesCount DESC, co.company_name ASC
            """, new { scope, academicYearId }, cancellationToken: ct))).AsList();

        var branchWise = (await c.QueryAsync<dynamic>(new CommandDefinition("""
            SELECT
                b.branch_id AS branchId,
                b.branch_name AS branchName,
                b.branch_code AS branchCode,
                COUNT(DISTINCT st.student_id) AS totalStudents,
                COUNT(DISTINCT a.application_id) AS applicationsCount,
                COUNT(DISTINCT CASE WHEN s.selection_status='SELECTED' THEN st.student_id END) AS placedStudents,
                COUNT(DISTINCT CASE WHEN s.joined_at IS NOT NULL THEN st.student_id END) AS joinedStudents,
                ROUND(AVG(CASE WHEN s.selection_status='SELECTED' AND s.offered_ctc > 0 THEN s.offered_ctc END), 2) AS averageCtc
            FROM branches b
            JOIN courses cr ON cr.course_id=b.course_id AND cr.deleted_at IS NULL
            LEFT JOIN students st ON st.branch_id=b.branch_id AND st.deleted_at IS NULL AND st.status=1
                AND (@scope IS NULL OR st.college_id=@scope)
            LEFT JOIN placement_applications a ON a.student_id=st.student_id AND a.deleted_at IS NULL
            LEFT JOIN placement_drives d ON d.drive_id=a.drive_id AND d.deleted_at IS NULL
                AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
            LEFT JOIN placement_selections s ON s.application_id=a.application_id AND s.deleted_at IS NULL
            WHERE b.deleted_at IS NULL AND (@scope IS NULL OR cr.college_id=@scope)
            GROUP BY b.branch_id, b.branch_name, b.branch_code
            ORDER BY placedStudents DESC, b.branch_name ASC
            """, new { scope, academicYearId }, cancellationToken: ct))).AsList();

        var driveWise = (await c.QueryAsync<dynamic>(new CommandDefinition("""
            SELECT
                d.drive_id AS driveId,
                d.drive_code AS driveCode,
                d.drive_name AS driveName,
                d.job_title AS jobTitle,
                d.drive_status AS driveStatus,
                d.vacancies AS vacancies,
                co.company_name AS companyName,
                COUNT(DISTINCT a.application_id) AS applicationsCount,
                COUNT(DISTINCT i.interview_id) AS interviewsCount,
                COUNT(DISTINCT CASE WHEN s.selection_status='SELECTED' THEN s.selection_id END) AS selectedCount,
                COUNT(DISTINCT CASE WHEN s.selection_status='SELECTED' AND s.offer_status IN ('ISSUED','ACCEPTED') THEN s.selection_id END) AS offersIssued,
                COUNT(DISTINCT CASE WHEN s.joined_at IS NOT NULL THEN s.selection_id END) AS joinedCount
            FROM placement_drives d
            JOIN companies co ON co.company_id=d.company_id AND co.deleted_at IS NULL
            LEFT JOIN placement_applications a ON a.drive_id=d.drive_id AND a.deleted_at IS NULL
            LEFT JOIN placement_interviews i ON i.application_id=a.application_id AND i.deleted_at IS NULL
            LEFT JOIN placement_selections s ON s.application_id=a.application_id AND s.deleted_at IS NULL
            WHERE d.deleted_at IS NULL AND (@scope IS NULL OR d.college_id=@scope)
              AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
            GROUP BY d.drive_id, d.drive_code, d.drive_name, d.job_title, d.drive_status, d.vacancies, co.company_name
            ORDER BY d.drive_id DESC
            """, new { scope, academicYearId }, cancellationToken: ct))).AsList();

        var upcomingInterviews = (await c.QueryAsync<dynamic>(new CommandDefinition("""
            SELECT
                i.interview_id AS interviewId,
                st.full_name AS studentName,
                st.student_code AS studentCode,
                co.company_name AS companyName,
                d.drive_name AS driveName,
                i.round_name AS roundName,
                i.interview_mode AS interviewMode,
                i.scheduled_at AS scheduledAt,
                i.venue AS venue,
                i.meeting_url AS meetingUrl
            FROM placement_interviews i
            JOIN placement_applications a ON a.application_id=i.application_id AND a.deleted_at IS NULL
            JOIN placement_drives d ON d.drive_id=a.drive_id AND d.deleted_at IS NULL
            JOIN companies co ON co.company_id=d.company_id AND co.deleted_at IS NULL
            JOIN students st ON st.student_id=a.student_id AND st.deleted_at IS NULL
            WHERE i.deleted_at IS NULL
              AND i.interview_status='SCHEDULED'
              AND (@scope IS NULL OR d.college_id=@scope)
              AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
            ORDER BY i.scheduled_at ASC
            LIMIT 8
            """, new { scope, academicYearId }, cancellationToken: ct))).AsList();

        var placedStudents = (await c.QueryAsync<dynamic>(new CommandDefinition("""
            SELECT
                s.selection_id AS selectionId,
                st.student_code AS studentCode,
                st.full_name AS studentName,
                b.branch_name AS branchName,
                co.company_name AS companyName,
                COALESCE(s.offered_job_title, d.job_title) AS jobTitle,
                s.offered_ctc AS offeredCtc,
                s.offer_status AS offerStatus,
                s.joined_at AS joinedAt
            FROM placement_selections s
            JOIN placement_applications a ON a.application_id=s.application_id AND a.deleted_at IS NULL
            JOIN placement_drives d ON d.drive_id=a.drive_id AND d.deleted_at IS NULL
            JOIN companies co ON co.company_id=d.company_id AND co.deleted_at IS NULL
            JOIN students st ON st.student_id=a.student_id AND st.deleted_at IS NULL
            LEFT JOIN branches b ON b.branch_id=st.branch_id AND b.deleted_at IS NULL
            WHERE s.deleted_at IS NULL
              AND s.selection_status='SELECTED'
              AND (@scope IS NULL OR d.college_id=@scope)
              AND (@academicYearId IS NULL OR d.academic_year_id=@academicYearId)
            ORDER BY s.selection_id DESC
            """, new { scope, academicYearId }, cancellationToken: ct))).AsList();

        long registeredCompanies = Convert.ToInt64(summary.registeredCompanies ?? 0);
        long totalApps = Convert.ToInt64(summary.totalApplications ?? 0);
        long selectedCount = Convert.ToInt64(summary.selectedCount ?? 0);
        decimal placementRatePercent = totalApps > 0 ? Math.Round((decimal)selectedCount * 100m / totalApps, 1) : 0m;

        return Ok(new
        {
            success = true,
            data = new
            {
                registeredCompanies,
                collegeId = scope,
                academicYearId,
                generatedAt = DateTimeOffset.UtcNow,
                summary = new
                {
                    registeredCompanies,
                    activeCompanies = Convert.ToInt64(summary.activeCompanies ?? 0),
                    totalDrives = Convert.ToInt64(summary.totalDrives ?? 0),
                    openDrives = Convert.ToInt64(summary.openDrives ?? 0),
                    completedDrives = Convert.ToInt64(summary.completedDrives ?? 0),
                    draftDrives = Convert.ToInt64(summary.draftDrives ?? 0),
                    totalApplications = totalApps,
                    pendingApplications = Convert.ToInt64(summary.pendingApplications ?? 0),
                    shortlistedCount = Convert.ToInt64(summary.shortlistedCount ?? 0),
                    selectedCount,
                    offersIssued = Convert.ToInt64(summary.offersIssued ?? 0),
                    pendingOffers = Convert.ToInt64(summary.pendingOffers ?? 0),
                    offersAccepted = Convert.ToInt64(summary.offersAccepted ?? 0),
                    joinedCount = Convert.ToInt64(summary.joinedCount ?? 0),
                    placementRatePercent,
                    highestCtc = summary.highestCtc,
                    averageCtc = summary.averageCtc,
                    lowestCtc = summary.lowestCtc,
                },
                companyWise,
                branchWise,
                driveWise,
                upcomingInterviews,
                placedStudents,
            }
        });
    }
}
