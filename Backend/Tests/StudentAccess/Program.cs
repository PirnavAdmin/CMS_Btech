using System.Reflection;
using System.Security.Claims;
using BTech.Controllers.V1;
using BTech.DTOs.AdminGovernance;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories;
using BTech.Repositories.Implementations;
using BTech.Repositories.Interfaces;
using BTech.Services.Implementations;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MySqlConnector;

var checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}

// 1. Verify eligibility rule matrix for all 4 enrollment/approval scenarios + staff separation
Check(AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Approved"),
    "Scenario 1: Enrolled + Approved student is eligible");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Pending"),
    "Scenario 2a: Enrolled + Pending student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Application Submitted"),
    "Scenario 2b: Enrolled + Application Submitted student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Under Review"),
    "Scenario 2c: Enrolled + Under Review student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Rejected"),
    "Scenario 3a: Enrolled + Rejected student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Approved", isRejected: true),
    "Scenario 3b: Rejected flag excludes student even if ApprovalStatus text is Approved");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Not Enrolled", "Approved"),
    "Scenario 4a: Not Enrolled + Approved student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Approved", isDeleted: true),
    "Scenario 4b: Deleted student is excluded");
Check(!AccessGovernanceService.IsEligibleForStudentAccess("Enrolled", "Approved", isStaffEmployee: true),
    "Scenario 5: Staff/employee profile is excluded from Student Access");

// 2. Verify service-layer filtering & deduplication (Scenario 6) + Staff separation
var fakeRepo = new StubAccessGovernanceRepository();
var service = new AccessGovernanceService(fakeRepo, NullLogger<AccessGovernanceService>.Instance);

var filtered = await service.GetStudentAccessAsync(7);
Check(filtered.Count == 1, "Service returns only 1 unique eligible student after filtering and deduplication");
Check(filtered[0].StudentId == 101 && filtered[0].StudentName == "Aarav Sharma",
    "Eligible Enrolled + Approved student appears once with expected details");
Check(filtered[0].RollNumber == "26CS001" && filtered[0].AdmissionNumber == "ADM2026001",
    "Eligible student preserves Roll Number and Admission Number");

var staff = await service.GetStaffAssignmentsAsync(7, null);
Check(staff.Count == 2 && staff.All(s => s.EmployeeProfileId > 0),
    "Teaching and Non-Teaching staff remain strictly in Staff Access");

var bootstrap = await service.GetBootstrapAsync(7, null);
Check(bootstrap.StudentAccess.Count == 1 && bootstrap.StaffAssignments.Count == 2,
    "Bootstrap exposes StudentAccess separately from StaffAssignments");

// 3. Verify SQL query invariants for backend filtering, tenant isolation, and anti-duplication
var sql = AccessGovernanceRepository.StudentAccessSql;
Check(sql.Contains("s.college_id = @collegeId", StringComparison.Ordinal),
    "SQL query enforces college/tenant isolation");
Check(sql.Contains("s.deleted_at IS NULL", StringComparison.Ordinal) && sql.Contains("s.status = 1", StringComparison.Ordinal),
    "SQL query enforces active enrolled student status");
Check(sql.Contains("sa.IsDeleted = 0", StringComparison.Ordinal)
    && sql.Contains("sa.IsActive = 1", StringComparison.Ordinal)
    && sql.Contains("sa.IsRejected = 0", StringComparison.Ordinal)
    && sql.Contains("= 'APPROVED'", StringComparison.Ordinal),
    "SQL query enforces Approved admission status and excludes pending/rejected admissions");
Check(sql.Contains("NOT EXISTS", StringComparison.Ordinal) && sql.Contains("employee_profiles ep", StringComparison.Ordinal),
    "SQL query prevents staff/employee profiles from mixing into Student Access");
Check(sql.Contains("MAX(ssa2.student_section_assignment_id)", StringComparison.Ordinal)
    && sql.Contains("MIN(ur2.user_role_id)", StringComparison.Ordinal),
    "SQL query constrains 1-to-many joins to avoid duplicate student rows");
Check(sql.Contains("LEFT JOIN student_profile_form_data spfd", StringComparison.Ordinal)
    && sql.Contains("spfd.student_id = s.student_id", StringComparison.Ordinal)
    && sql.Contains("LEFT JOIN users u", StringComparison.Ordinal),
    "SQL query retrieves StudentId-scoped roll number sources without changing eligibility joins");

// 3a-roles. Verify Role UserCount SQL enforces active users, college scoping, active students, and excludes rejected/resubmitted student access
var roleCountSql = AccessGovernanceRepository.BuildRoleSelectSql(
    "r.deleted_at IS NULL",
    ";",
    hasStudentsTable: true,
    hasStudentAccessApprovalsTable: true);
Check(roleCountSql.Contains("LEFT JOIN users u ON u.user_id=ur.user_id AND u.status=1 AND u.deleted_at IS NULL", StringComparison.Ordinal),
    "Role UserCount SQL joins only active non-deleted users");
Check(roleCountSql.Contains("@collegeId IS NULL OR u.college_id=@collegeId", StringComparison.Ordinal),
    "Role UserCount SQL enforces college scoping when collegeId is supplied");
Check(roleCountSql.Contains("s_act.deleted_at IS NULL", StringComparison.Ordinal) && roleCountSql.Contains("s_act.status = 1", StringComparison.Ordinal),
    "Role UserCount SQL requires active non-deleted student records for linked STUDENT accounts");
Check(roleCountSql.Contains("IN ('REJECTED', 'RESUBMITTED')", StringComparison.Ordinal),
    "Role UserCount SQL excludes rejected and resubmitted student access records");

// 3b. Verify StudentRollNumberResolver mapping invariants
Check(StudentRollNumberResolver.ResolveRollNumber("26CSE001", null, null, null, "ADM2026002", "REG-2026-483277") == "26CSE001",
    "Resolver returns allocated roll number from students.student_code");
Check(StudentRollNumberResolver.ResolveRollNumber("ADM2026088", """{"academic":{"rollNumber":"26ECE014"}}""", null, null, "ADM2026088", "REG-2026-468699") == "26ECE014",
    "Resolver retrieves StudentId-keyed roll number from student_profile_form_data when student_code is an admission number");
Check(StudentRollNumberResolver.ResolveRollNumber("REG-2026-530868", null, "26IT003", null, "REG-2026-530868", "REG-2026-530868") == "26IT003",
    "Resolver retrieves roll number from linked user login ID when student_code is a registration number");
Check(StudentRollNumberResolver.ResolveRollNumber("STU002", null, null, "21B01A002", "ADM2021002", "REG2021002") == "21B01A002",
    "Resolver falls back to student_academic_details.RollNumber when student_code is a generic STU code");
Check(StudentRollNumberResolver.ResolveRollNumber("ADM2026088", """{"rollNumber":"ADM2026088"}""", "ADM2026088", null, "ADM2026088", "REG-2026-468699") == null,
    "Resolver returns null (Not Allotted) when only admission/registration numbers exist");
Check(StudentRollNumberResolver.ResolveRollNumber("REG-2026-633933", null, null, null, "REG-2026-633933", "REG-2026-633933") == null,
    "Resolver returns null (Not Allotted) when roll number has genuinely not been allocated");

// 3c. Verify automatic Student Profile roll prefix & read-only roll locking
Check(StudentRollNumberResolver.BuildAutomaticRollPrefix("2026-27", "raghavendra engineering college", "RECE", "concret management", "CVE-CM") == "26REC01",
    "Automatic prefix derives 26REC01 for 2026-27 REC Concrete Management (Civil)");
Check(StudentRollNumberResolver.BuildAutomaticRollPrefix("2026-27", "raghavendra engineering college", "RECE", "CSE", "CSE") == "26REC05",
    "Automatic prefix derives 26REC05 for 2026-27 REC CSE");
Check(StudentRollNumberResolver.BuildAutomaticRollPrefix("2026-27", "IARE Engineering College", "IEC", "Signals and Systems (ECE-S/S)", "ECE-S/S") == "26IEC04",
    "Automatic prefix derives 26IEC04 for ECE branch without substring collision");
Check(StudentRollNumberResolver.BuildAutomaticRollPrefix("2026-27", "CMR University", "CMRU", "Computer Science and Engineering", "CSE") == "26CU05",
    "Automatic prefix derives 26CU05 for Computer Science without 'ce' substring collision");
var lockedJson = StudentRollNumberResolver.LockRollNumberInFormJson("""{"rollNumber":"MANUAL999","academic":{"rollNumber":"MANUAL999","branch":"CSE"}}""", "26REC0501");
Check(StudentRollNumberResolver.ExtractFromFormDataJson(lockedJson) == "26REC0501",
    "Profile update locks rollNumber to server-allocated canonical value and rejects manual overrides");

// 4. Verify module permission mapping and cross-college controller isolation
var moduleResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveModule", BindingFlags.NonPublic | BindingFlags.Static)!;
var actionResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveAction", BindingFlags.NonPublic | BindingFlags.Static)!;
const string route = "/api/v1/access-governance/student-access";
Check((string?)moduleResolver.Invoke(null, new object[] { route }) == "roles_permissions",
    "Student Access route maps to roles_permissions module");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", route }) == "view",
    "Student Access GET maps to view permission");

var controller = new AccessGovernanceController(
    service,
    NullLogger<AccessGovernanceController>.Instance,
    new ConfigurationBuilder().Build());
controller.ControllerContext = new ControllerContext
{
    HttpContext = new DefaultHttpContext
    {
        User = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "99"),
            new Claim(ClaimTypes.Role, "SUPER_ADMIN"),
        }, "TestAuth"))
    }
};
var actionResult = await controller.GetStudentAccess(collegeId: 7);
Check(actionResult is OkObjectResult ok && ok.StatusCode == 200,
    "Controller GetStudentAccess returns 200 OK for valid scoped request");

// 5. Verify Student Access workflow (Approve, Reject + reason, Reconsider; no AssignStudentRollNumber in Access; no separate RollNumber on Admissions)
Check(typeof(AccessGovernanceController).GetMethod("AssignStudentRollNumber") == null,
    "AccessGovernanceController does not expose AssignStudentRollNumber endpoint");
Check(typeof(BTech.DTOs.StudentAdmission.StudentAdmissionResponseDto).GetProperty("RollNumber") == null,
    "StudentAdmissionResponseDto does not expose a separate RollNumber property");

var rejectEmptyFailed = false;
try { await service.RejectStudentAccessAsync(101, 7, "   ", 99); }
catch (ArgumentException) { rejectEmptyFailed = true; }
Check(rejectEmptyFailed, "RejectStudentAccess requires a non-empty rejection reason");

var approveRes = await controller.ApproveStudentAccess(101, collegeId: 7, new ApproveStudentAccessRequest { Remarks = "OK" });
Check(approveRes is OkObjectResult appOk && appOk.Value is { } && ((StudentAccessRecordDto?)appOk.Value.GetType().GetProperty("data")?.GetValue(appOk.Value))?.AccessApprovalStatus == "Approved"
    && ((StudentAccessRecordDto?)appOk.Value.GetType().GetProperty("data")?.GetValue(appOk.Value))?.RollNumberAllocationStatus == "Not Allotted",
    "Controller ApproveStudentAccess approves access independently without fabricating roll allocation");

var rejectRes = await controller.RejectStudentAccess(101, collegeId: 7, new RejectStudentAccessRequest { Reason = "Pending verification" });
Check(rejectRes is OkObjectResult rejOk && ((StudentAccessRecordDto?)rejOk.Value?.GetType().GetProperty("data")?.GetValue(rejOk.Value))?.AccessApprovalStatus == "Rejected"
    && ((StudentAccessRecordDto?)rejOk.Value?.GetType().GetProperty("data")?.GetValue(rejOk.Value))?.AccessRejectionReason == "Pending verification",
    "Controller RejectStudentAccess captures rejection status and reason");

var reconsiderRes = await controller.ReconsiderStudentAccess(101, collegeId: 7, new ReconsiderStudentAccessRequest { Notes = "Documents rechecked" });
Check(reconsiderRes is OkObjectResult recOk && ((StudentAccessRecordDto?)recOk.Value?.GetType().GetProperty("data")?.GetValue(recOk.Value))?.AccessApprovalStatus == "Resubmitted",
    "Controller ReconsiderStudentAccess reopens rejected student access");

foreach (var workflowRoute in new[]
{
    "/api/v1/access-governance/student-access/25/approve",
    "/api/v1/access-governance/student-access/25/reject",
    "/api/v1/access-governance/student-access/25/reconsider"
})
{
    Check((string?)moduleResolver.Invoke(null, new object[] { workflowRoute }) == "roles_permissions",
        $"Student Access workflow route {workflowRoute} maps to roles_permissions module");
}

if (args.Contains("--live-tenants", StringComparer.OrdinalIgnoreCase))
{
    var backendDir = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
    if (!File.Exists(Path.Combine(backendDir, "appsettings.json")))
        backendDir = Directory.GetCurrentDirectory();

    var config = new ConfigurationBuilder()
        .SetBasePath(backendDir)
        .AddJsonFile("appsettings.json", optional: false)
        .AddJsonFile("appsettings.Development.json", optional: true)
        .AddUserSecrets(typeof(AccessGovernanceController).Assembly, optional: true)
        .AddEnvironmentVariables()
        .Build();

    var mtSettings = Options.Create(config.GetSection("MultiTenancy").Get<MultiTenancySettings>() ?? new MultiTenancySettings());
    var masterFactory = new MasterConnectionFactory(config, mtSettings);
    using var cache = new MemoryCache(new MemoryCacheOptions());
    var catalog = new TenantCatalogService(masterFactory, cache, mtSettings);
    var tenants = await catalog.GetAllActiveTenantsAsync();
    Check(tenants.Count > 0, $"Loaded {tenants.Count} active tenants from master DB");

    foreach (var tenant in tenants)
    {
        var tenantContext = new TenantContext();
        tenantContext.SetTenant(tenant);
        var tenantFactory = new TenantConnectionFactory(tenantContext, catalog, masterFactory, mtSettings);
        var repo = new AccessGovernanceRepository(tenantFactory, NullLogger<AccessGovernanceRepository>.Instance);
        var liveService = new AccessGovernanceService(repo, NullLogger<AccessGovernanceService>.Instance);

        var profileRepo = new StudentProfileMainRepository(tenantFactory, NullLogger<StudentProfileMainRepository>.Instance);
        var firstProfileLoad = (await profileRepo.GetAllAsync(tenant.CollegeId, null, null, null, null, null, null, null, null)).ToList();
        var profileRows = (await profileRepo.GetAllAsync(tenant.CollegeId, null, null, null, null, null, null, null, null)).ToList();

        var studentRows = await liveService.GetStudentAccessAsync(tenant.CollegeId);
        var staffRows = await liveService.GetStaffAssignmentsAsync(tenant.CollegeId, null);

        Check(studentRows.Select(s => s.StudentId).Distinct().Count() == studentRows.Count,
            $"Tenant {tenant.CollegeId} ({tenant.DatabaseName}): no duplicate StudentId in {studentRows.Count} eligible students");

        var staffUserIds = staffRows.Select(s => s.UserId).ToHashSet();
        Check(studentRows.All(s => !s.UserId.HasValue || !staffUserIds.Contains(s.UserId.Value)),
            $"Tenant {tenant.CollegeId} ({tenant.DatabaseName}): Student Access does not overlap with Staff Access ({staffRows.Count} staff)");

        await using var conn = tenantFactory.CreateConnection();
        var counts = await conn.QuerySingleAsync<(int TotalStudents, int ActiveStudents, int ApprovedStudents, int PendingOrDraftAdmissions, int RejectedAdmissions)>("""
            SELECT
                (SELECT COUNT(*) FROM students WHERE college_id=@collegeId AND deleted_at IS NULL) AS TotalStudents,
                (SELECT COUNT(*) FROM students WHERE college_id=@collegeId AND deleted_at IS NULL AND status=1) AS ActiveStudents,
                (SELECT COUNT(*) FROM students s INNER JOIN studentadmissions sa ON sa.AdmissionId=s.admission_id
                 WHERE s.college_id=@collegeId AND s.deleted_at IS NULL AND s.status=1 AND sa.IsDeleted=0 AND sa.IsActive=1 AND sa.IsRejected=0
                   AND UPPER(TRIM(COALESCE(NULLIF(sa.AdmissionStatus,''),sa.Status,'')))='APPROVED') AS ApprovedStudents,
                (SELECT COUNT(*) FROM studentadmissions WHERE IsDeleted=0 AND IsRejected=0 AND UPPER(TRIM(COALESCE(AdmissionStatus,''))) NOT IN ('APPROVED','REJECTED')) AS PendingOrDraftAdmissions,
                (SELECT COUNT(*) FROM studentadmissions WHERE IsDeleted=0 AND (IsRejected=1 OR UPPER(TRIM(COALESCE(AdmissionStatus,'')))='REJECTED')) AS RejectedAdmissions;
            """, new { collegeId = tenant.CollegeId });

        Check(studentRows.Count == counts.ApprovedStudents,
            $"Tenant {tenant.CollegeId} ({tenant.DatabaseName}): returned {studentRows.Count} eligible students (expected {counts.ApprovedStudents}; pending/draft={counts.PendingOrDraftAdmissions}, rejected={counts.RejectedAdmissions})");

        if (studentRows.Count > 0)
        {
            var tenantConnStr = tenantFactory.GetMasterOrTenantConnectionString();
            var dbOptions = new DbContextOptionsBuilder<BTech.Data.ApplicationDbContext>()
                .UseMySql(tenantConnStr, ServerVersion.AutoDetect(tenantConnStr));
            await using var dbContext = new BTech.Data.ApplicationDbContext(dbOptions.Options);
            var admissionRepo = new StudentAdmissionRepository(dbContext);
            var approvedAdmissions = await admissionRepo.GetAllAsync(null, "APPROVED", 1, 100, collegeId: tenant.CollegeId);

            var allocatedRollsForApproved = studentRows
                .Select(s => s.RollNumber)
                .Where(r => !string.IsNullOrWhiteSpace(r))
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            Check(allocatedRollsForApproved.Count == studentRows.Count,
                $"Tenant {tenant.CollegeId}: every approved enrolled student has a unique automatically persisted RollNumber ({allocatedRollsForApproved.Count}/{studentRows.Count})");

            foreach (var acc in studentRows)
            {
                var firstProf = firstProfileLoad.FirstOrDefault(p => p.StudentId == acc.StudentId);
                var prof = profileRows.FirstOrDefault(p => p.StudentId == acc.StudentId);
                var preview = await profileRepo.GetPreviewAsync(acc.StudentId, tenant.CollegeId);
                var adm = approvedAdmissions.Items.FirstOrDefault(a => a.AdmissionId == acc.AdmissionId);
                var admDetail = acc.AdmissionId.HasValue ? await admissionRepo.GetByIdAsync(acc.AdmissionId.Value) : null;

                var rawDiag = await conn.QuerySingleOrDefaultAsync<dynamic>("""
                    SELECT c.college_name AS CollegeName, c.college_code AS CollegeCode,
                           b.branch_name AS BranchName, b.branch_code AS BranchCode,
                           ay.academic_year_name AS AcademicYearName,
                           s.student_code AS RawStudentCode, u.employee_user_id AS UserLoginId
                    FROM students s
                    LEFT JOIN studentadmissions sa ON sa.AdmissionId = s.admission_id
                    LEFT JOIN colleges c ON c.college_id = s.college_id
                    LEFT JOIN branches b ON b.branch_id = COALESCE(s.branch_id, sa.AcademicBranchId)
                    LEFT JOIN academicyears ay ON ay.academic_year_id = COALESCE(s.academic_year_id, sa.AcademicYearId)
                    LEFT JOIN users u ON u.user_id = s.user_id
                    WHERE s.student_id = @studentId LIMIT 1;
                    """, new { studentId = acc.StudentId });
                Console.WriteLine(
                    $"  SYNC[{tenant.CollegeId}] StudentId={acc.StudentId} AdmId={acc.AdmissionId} Name={acc.StudentName} | " +
                    $"College={rawDiag?.CollegeName} ({rawDiag?.CollegeCode}) | Branch={rawDiag?.BranchName} ({rawDiag?.BranchCode}) | Year={rawDiag?.AcademicYearName} | " +
                    $"RawCode={rawDiag?.RawStudentCode} | UserLogin={rawDiag?.UserLoginId} | " +
                    $"AdmNo={acc.AdmissionNumber} | RegNo={acc.RegistrationNumber} | " +
                    $"AccessStatus={acc.AccessApprovalStatus} (RollStatus={acc.RollNumberAllocationStatus}, SectionStatus={acc.SectionAssignmentStatus}) | " +
                    $"Roll=[Access:{acc.RollNumber ?? "NULL"}, Prof:{prof?.RollNumber ?? "NULL"}, Prev:{preview?.Summary?.RollNumber ?? "NULL"}] | " +
                    $"Section=[Access:{acc.Section ?? "NULL"}, Prof:{prof?.Section ?? "NULL"}, Prev:{preview?.AcademicInformation?.Section ?? "NULL"}] | " +
                    $"Sem=[Access:{acc.Semester?.ToString() ?? "NULL"}, Prof:{prof?.Semester?.ToString() ?? "NULL"}, Prev:{preview?.AcademicInformation?.Semester?.ToString() ?? "NULL"}]");

                Check(!string.IsNullOrWhiteSpace(prof?.RollNumber)
                    && StudentRollNumberResolver.NormalizeAllocatedRollNumber(prof.RollNumber, acc.AdmissionNumber, acc.RegistrationNumber) == prof.RollNumber,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): StudentProfile auto-assigned canonical RollNumber [{prof?.RollNumber}] distinct from AdmNo/RegNo");
                Check(firstProf?.RollNumber == prof!.RollNumber,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): automatic RollNumber [{prof!.RollNumber}] is persistent and idempotent across reloads");
                Check(acc.RollNumberAllocationStatus == "Allotted" && acc.RollNumber == prof.RollNumber && acc.RollNumber == preview!.Summary!.RollNumber,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): StudentAccess fetched RollNumber [{acc.RollNumber}] matching StudentProfile & preview");
                Check(acc.SectionAssignmentStatus == (string.IsNullOrWhiteSpace(acc.Section) ? "Not Assigned" : "Assigned"),
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): independent SectionAssignmentStatus [{acc.SectionAssignmentStatus}] matches Section");
                Check(adm != null && admDetail != null,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): present in Approved Admissions list & detail with unchanged AdmNo={adm!.AdmissionNo}");
                Check(acc.Section == prof.Section && acc.Section == preview!.AcademicInformation!.Section,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): Section [{acc.Section ?? "Not Assigned"}] matches between StudentAccess and StudentProfile");
                Check(acc.Semester == prof.Semester && acc.Semester == preview!.AcademicInformation!.Semester,
                    $"Tenant {tenant.CollegeId} ({acc.StudentName}): Semester [{acc.Semester?.ToString() ?? "Not Assigned"}] matches between StudentAccess and StudentProfile");
            }
        }
    }
}

Console.WriteLine($"{checks} backend Student Access checks passed.");

file sealed class StubAccessGovernanceRepository : IAccessGovernanceRepository
{
    public Task<List<StudentAccessRecordDto>> GetStudentAccessAsync(long collegeId, string? search = null, long? branchId = null, long? academicYearId = null, long? sectionId = null)
    {
        return Task.FromResult(new List<StudentAccessRecordDto>
        {
            new()
            {
                StudentId = 101,
                AdmissionId = 501,
                CollegeId = collegeId,
                StudentName = "Aarav Sharma",
                RollNumber = "26CS001",
                AdmissionNumber = "ADM2026001",
                Branch = "CSE",
                Section = "Section A",
                AcademicYear = "2026-27",
                Mobile = "9876543210",
                Email = "aarav@college.edu",
                ApprovalStatus = "Approved",
                EnrollmentStatus = "Enrolled"
            },
            // Duplicate of student 101 (must be deduplicated)
            new()
            {
                StudentId = 101,
                AdmissionId = 501,
                CollegeId = collegeId,
                StudentName = "Aarav Sharma",
                RollNumber = "26CS001",
                AdmissionNumber = "ADM2026001",
                ApprovalStatus = "Approved",
                EnrollmentStatus = "Enrolled"
            },
            // Enrolled + Pending
            new()
            {
                StudentId = 102,
                AdmissionId = 502,
                CollegeId = collegeId,
                StudentName = "Pending Student",
                ApprovalStatus = "Pending",
                EnrollmentStatus = "Enrolled"
            },
            // Enrolled + Rejected
            new()
            {
                StudentId = 103,
                AdmissionId = 503,
                CollegeId = collegeId,
                StudentName = "Rejected Student",
                ApprovalStatus = "Rejected",
                EnrollmentStatus = "Enrolled"
            },
            // Not Enrolled + Approved
            new()
            {
                StudentId = 104,
                AdmissionId = 504,
                CollegeId = collegeId,
                StudentName = "Not Enrolled Student",
                ApprovalStatus = "Approved",
                EnrollmentStatus = "Not Enrolled"
            }
        });
    }

    public Task<List<StaffAccessAssignmentDto>> GetStaffAssignmentsAsync(long collegeId, string? search) =>
        Task.FromResult(new List<StaffAccessAssignmentDto>
        {
            new() { EmployeeProfileId = 1, UserId = 11, FullName = "Dr. Meera Rao", Designation = "Professor", RoleCode = "FACULTY" },
            new() { EmployeeProfileId = 2, UserId = 12, FullName = "Kiran Kumar", Designation = "Lab Assistant", RoleCode = "LAB_ASSISTANT" }
        });

    public Task<List<AccessRoleDto>> GetRolesAsync(string? search, string? category, byte? status, long? collegeId = null) => Task.FromResult(new List<AccessRoleDto>());
    public Task<AccessRoleDto?> GetRoleAsync(long roleId, long? collegeId = null) => Task.FromResult<AccessRoleDto?>(null);
    public Task<bool> RoleNameExistsAsync(string roleName, long? excludeRoleId = null, long? collegeId = null) => Task.FromResult(false);
    public Task<bool> RoleCodeExistsAsync(string roleCode, long? excludeRoleId = null) => Task.FromResult(false);
    public Task<long> CreateRoleAsync(SaveAccessRoleRequest request, byte status, long? actorUserId) => Task.FromResult(0L);
    public Task<long> CreateRoleAndPermissionsAsync(SaveAccessRoleRequest request, byte status, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null) => Task.FromResult(0L);
    public Task<bool> UpdateRoleAsync(long roleId, SaveAccessRoleRequest request, byte status, long? actorUserId) => Task.FromResult(false);
    public Task<bool> UpdateRoleAndPermissionsAsync(long roleId, SaveAccessRoleRequest request, byte status, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null) => Task.FromResult(false);
    public Task<int> CountActiveRoleAssignmentsAsync(long roleId) => Task.FromResult(0);
    public Task<bool> SoftDeleteRoleAsync(long roleId, long? actorUserId) => Task.FromResult(false);
    public Task<Dictionary<string, PermissionActionsDto>> GetRolePermissionsAsync(long roleId, long? collegeId = null) => Task.FromResult(new Dictionary<string, PermissionActionsDto>());
    public Task ReplaceRolePermissionsAsync(long roleId, IReadOnlyDictionary<string, PermissionActionsDto> permissions, long? actorUserId, long? collegeId = null) => Task.CompletedTask;
    public Task<List<DesignationDto>> GetDesignationsAsync(long collegeId, string? search, string? category, byte? status) => Task.FromResult(new List<DesignationDto>());
    public Task<DesignationDto?> GetDesignationAsync(long designationId, long collegeId) => Task.FromResult<DesignationDto?>(null);
    public Task<bool> DesignationCodeExistsAsync(long collegeId, string code, long? excludeDesignationId = null) => Task.FromResult(false);
    public Task<long> CreateDesignationAsync(long collegeId, SaveDesignationRequest request, byte status, long? actorUserId) => Task.FromResult(0L);
    public Task<bool> UpdateDesignationAsync(long designationId, long collegeId, SaveDesignationRequest request, byte status, long? actorUserId) => Task.FromResult(false);
    public Task<int> CountDesignationAssignmentsAsync(long designationId) => Task.FromResult(0);
    public Task<bool> SoftDeleteDesignationAsync(long designationId, long collegeId, long? actorUserId) => Task.FromResult(false);
    public Task<StaffAccessAssignmentDto?> SaveStaffAssignmentAsync(long employeeProfileId, long collegeId, SaveStaffAccessAssignmentRequest request, long? actorUserId) => Task.FromResult<StaffAccessAssignmentDto?>(null);
    public Task<StudentAccessRecordDto?> ApproveStudentAccessAsync(long studentId, long collegeId, string? remarks, long? actorUserId) =>
        Task.FromResult<StudentAccessRecordDto?>(new StudentAccessRecordDto { StudentId = studentId, CollegeId = collegeId, AccessApprovalStatus = "Approved", RollNumberAllocationStatus = "Not Allotted" });
    public Task<StudentAccessRecordDto?> RejectStudentAccessAsync(long studentId, long collegeId, string reason, long? actorUserId) =>
        Task.FromResult<StudentAccessRecordDto?>(new StudentAccessRecordDto { StudentId = studentId, CollegeId = collegeId, AccessApprovalStatus = "Rejected", AccessRejectionReason = reason, RollNumberAllocationStatus = "Not Allotted" });
    public Task<StudentAccessRecordDto?> ReconsiderStudentAccessAsync(long studentId, long collegeId, string? notes, long? actorUserId) =>
        Task.FromResult<StudentAccessRecordDto?>(new StudentAccessRecordDto { StudentId = studentId, CollegeId = collegeId, AccessApprovalStatus = "Resubmitted", AccessResubmissionNotes = notes, RollNumberAllocationStatus = "Not Allotted" });
}
