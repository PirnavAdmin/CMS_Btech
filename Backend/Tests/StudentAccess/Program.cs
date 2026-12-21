using System.Reflection;
using System.Security.Claims;
using BTech.Controllers.V1;
using BTech.DTOs.AdminGovernance;
using BTech.Middleware;
using BTech.MultiTenancy;
using BTech.Repositories.Implementations;
using BTech.Repositories.Interfaces;
using BTech.Services.Implementations;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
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
}
