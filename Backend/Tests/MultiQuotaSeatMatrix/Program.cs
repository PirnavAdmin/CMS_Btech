using System.Reflection;
using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.Repositories.Implementations;
using BTech.Services.Fees;
using BTech.Services.Implementations;

var checks = 0;

void Check(bool condition, string name)
{
    if (!condition) throw new Exception("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}

void Reject(Action action, string name)
{
    try { action(); }
    catch (ArgumentException) { Check(true, name); return; }
    throw new Exception("FAIL: expected ArgumentException: " + name);
}

// 1. All 7 active course departments + 2. No branches + 3. NULL intake + 4. Partial intake + 5. BTECH vs PG under one dept
var departments = new List<SeatQuotaMatrixRules.DepartmentSourceRow>
{
    new() { DepartmentId = 64, DepartmentCode = "BSC", DepartmentName = "Bachelor of science" },
    new() { DepartmentId = 65, DepartmentCode = "CHE", DepartmentName = "Chemistry" },
    new() { DepartmentId = 61, DepartmentCode = "CVE", DepartmentName = "CIVIL" },
    new() { DepartmentId = 53, DepartmentCode = "CSE", DepartmentName = "Computers science of engineering" },
    new() { DepartmentId = 56, DepartmentCode = "ECE", DepartmentName = "electronics and communication" },
    new() { DepartmentId = 59, DepartmentCode = "ME", DepartmentName = "Mechanical" },
    new() { DepartmentId = 63, DepartmentCode = "PD", DepartmentName = "Production Department" },
};

var branches = new List<SeatQuotaMatrixRules.BranchSourceRow>
{
    new() { BranchId = 56, DepartmentId = 64, CourseId = 10, BranchCode = "CHE", BranchName = "Chemistry", CourseCode = "DEG", CourseName = "Degree", CourseType = "DEG", IntakeCapacity = null },
    new() { BranchId = 50, DepartmentId = 61, CourseId = 11, BranchCode = "CVE", BranchName = "civil", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = null },
    new() { BranchId = 52, DepartmentId = 61, CourseId = 11, BranchCode = "CVE-CM", BranchName = "concret management", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = 60 },
    new() { BranchId = 41, DepartmentId = 53, CourseId = 11, BranchCode = "CSE", BranchName = "CSE", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = null },
    new() { BranchId = 53, DepartmentId = 53, CourseId = 12, BranchCode = "112", BranchName = "CSE", CourseCode = "PG", CourseName = "M.Tech", CourseType = "PG", IntakeCapacity = null },
    new() { BranchId = 43, DepartmentId = 56, CourseId = 12, BranchCode = "ECE", BranchName = "electronics and communication", CourseCode = "PG", CourseName = "M.Tech", CourseType = "PG", IntakeCapacity = 60 },
    new() { BranchId = 51, DepartmentId = 56, CourseId = 11, BranchCode = "ECE-SS", BranchName = "signalas and systems", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = 60 },
    new() { BranchId = 48, DepartmentId = 59, CourseId = 11, BranchCode = "ME", BranchName = "Mechanical branch", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = null },
    new() { BranchId = 55, DepartmentId = 63, CourseId = 13, BranchCode = "DPE", BranchName = "Diploma in Production Engineering", CourseCode = "DP", CourseName = "Diploma", CourseType = "DP", IntakeCapacity = null },
};

// 9. Existing Management admission with no quota configuration + Unspecified admission never misclassified as Management
var liveLikeAdmissions = new List<SeatQuotaMatrixRules.AdmissionQuotaCountRow>
{
    new() { DepartmentId = 61, CourseId = 11, BranchId = 52, AdmissionQuota = "Management", StudentCount = 1 },
    new() { DepartmentId = 61, CourseId = 11, BranchId = 52, AdmissionQuota = "Government / Convener", StudentCount = 1 },
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AdmissionQuota = null, StudentCount = 1 },
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AdmissionQuota = "NRI", StudentCount = 1 },
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AdmissionQuota = "Government / Convener", StudentCount = 1 },
};

var unconfiguredDashboard = SeatQuotaMatrixRules.BuildDashboard(
    collegeId: 118,
    requestedAcademicYearId: 70,
    academicYearName: "2026-27",
    departments,
    branches,
    Array.Empty<SeatQuotaMatrixRules.QuotaConfigSourceRow>(),
    liveLikeAdmissions);

Check(unconfiguredDashboard.Summary.TotalDepartments == 7, "All 7 active course departments are returned");
Check(unconfiguredDashboard.Summary.TotalIntake == 180, "Configured intake reflects only non-null branches (180)");
Check(unconfiguredDashboard.Summary.CompleteIntakeDepartments == 1, "Only ECE has complete intake (1 of 7)");
Check(unconfiguredDashboard.Summary.PartialIntakeDepartments == 1, "CVE is marked partial intake (1 of 2 branches NULL)");
Check(unconfiguredDashboard.Summary.MissingIntakeDepartments == 4, "BSC, CSE, ME, PD are marked missing intake");
Check(unconfiguredDashboard.Summary.NoBranchDepartments == 1, "CHE is marked no active branches");
Check(unconfiguredDashboard.Summary.IncompleteIntakeDepartments == 6, "6 of 7 departments are incomplete intake");
Check(unconfiguredDashboard.Summary.HasPartialIntake, "Summary flags incomplete/partial intake warning");
Check(unconfiguredDashboard.Summary.MissingIntakeBranchCount == 6, "Identifies all 6 branches with NULL intake_capacity");

var cveDept = unconfiguredDashboard.Departments.Single(d => d.DepartmentCode == "CVE");
Check(cveDept.IntakeStatus == "PARTIAL" && !cveDept.IsIntakeConfigured && cveDept.IsIntakePartiallyConfigured,
    "CVE with 1 NULL and 1 configured branch is PARTIAL rather than complete");
Check(cveDept.MissingIntakeBranches.Single() == "CVE (BTECH)", "CVE explicitly lists NULL branch CVE (BTECH)");
Check(cveDept.TotalManagementSeats == 0 && cveDept.FilledManagementSeats == 1 && cveDept.OverFilledSeats == 1,
    "Existing Management admission with no quota config stays visible and sets OverFilledSeats = 1 instead of hiding it");
Check(cveDept.Warnings.Any(w => w.Code == "PARTIAL_BRANCH_INTAKE") && cveDept.Warnings.Any(w => w.Code == "FILLED_WITHOUT_ALLOCATION"),
    "CVE triggers both partial intake and filled-without-allocation warnings");

var cheDept = unconfiguredDashboard.Departments.Single(d => d.DepartmentCode == "CHE");
Check(cheDept.IntakeStatus == "NO_BRANCHES" && cheDept.BranchCount == 0 && cheDept.TotalIntake == 0
    && cheDept.FilledPercentage == 0m && cheDept.RemainingPercentage == 0m && cheDept.AvailableManagementSeats == 0,
    "Department with no branches handles 0 intake without division by zero or negative seats");

var cseDept = unconfiguredDashboard.Departments.Single(d => d.DepartmentCode == "CSE");
Check(cseDept.FilledManagementSeats == 0 && cseDept.UnspecifiedQuotaStudents == 1 && cseDept.TotalApprovedEnrolledStudents == 3,
    "CSE Admission with NULL AdmissionQuota is isolated under UNSPECIFIED and never classified as Management");

// 5 & 6 & 7. Course-specific (BTECH vs PG), multi-year fallback, and multi-quota allocation + overall non-dilution
var multiQuotaConfigs = new List<SeatQuotaMatrixRules.QuotaConfigSourceRow>
{
    // ECE BTECH (branch 51, course 11, year 70): Convener 70%, Management 20%, NRI 5%, TFWS 5% = 100%
    new() { DepartmentId = 56, CourseId = 11, BranchId = 0, AcademicYearId = 70, QuotaCode = "GOVT_CONVENER", QuotaLabel = "Government / Convener", QuotaPercentage = 70m, DisplayOrder = 10, IsActive = true },
    new() { DepartmentId = 56, CourseId = 11, BranchId = 0, AcademicYearId = 70, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 20m, DisplayOrder = 20, IsActive = true },
    new() { DepartmentId = 56, CourseId = 11, BranchId = 0, AcademicYearId = 70, QuotaCode = "NRI", QuotaLabel = "NRI", QuotaPercentage = 5m, DisplayOrder = 30, IsActive = true },
    new() { DepartmentId = 56, CourseId = 11, BranchId = 0, AcademicYearId = 70, QuotaCode = "TFWS", QuotaLabel = "TFWS", QuotaPercentage = 5m, DisplayOrder = 100, IsActive = true },
    // ECE PG (branch 43, course 12, year 70): Convener 50%, Management 30%, Institutional 10% = 90%
    new() { DepartmentId = 56, CourseId = 12, BranchId = 0, AcademicYearId = 70, QuotaCode = "GOVT_CONVENER", QuotaLabel = "Government / Convener", QuotaPercentage = 50m, DisplayOrder = 10, IsActive = true },
    new() { DepartmentId = 56, CourseId = 12, BranchId = 0, AcademicYearId = 70, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 30m, DisplayOrder = 20, IsActive = true },
    new() { DepartmentId = 56, CourseId = 12, BranchId = 0, AcademicYearId = 70, QuotaCode = "INSTITUTIONAL", QuotaLabel = "Institutional", QuotaPercentage = 10m, DisplayOrder = 50, IsActive = true },
    // Legacy/Year-0 dept config for CVE that year 71 can fall back to or year 70 override
    new() { DepartmentId = 61, CourseId = 0, BranchId = 0, AcademicYearId = 0, QuotaCode = "NRI_SPONSORED", QuotaLabel = "NRI Sponsored", QuotaPercentage = 5m, DisplayOrder = 40, IsActive = true },
};

var configuredAdmissions = new List<SeatQuotaMatrixRules.AdmissionQuotaCountRow>
{
    new() { DepartmentId = 56, CourseId = 11, BranchId = 51, AdmissionQuota = "Government / Convener", StudentCount = 40 },
    new() { DepartmentId = 56, CourseId = 11, BranchId = 51, AdmissionQuota = "Management", StudentCount = 15 }, // overfilled: 15 > 12 allocated!
    new() { DepartmentId = 56, CourseId = 11, BranchId = 51, AdmissionQuota = "TFWS", StudentCount = 2 },
    new() { DepartmentId = 56, CourseId = 12, BranchId = 43, AdmissionQuota = "Management", StudentCount = 5 },
};

var configuredDashboard = SeatQuotaMatrixRules.BuildDashboard(
    118,
    70,
    "2026-27",
    departments,
    branches,
    multiQuotaConfigs,
    configuredAdmissions);

var eceDept = configuredDashboard.Departments.Single(d => d.DepartmentCode == "ECE");
var eceBtech = eceDept.Branches.Single(b => b.BranchId == 51);
var ecePg = eceDept.Branches.Single(b => b.BranchId == 43);

Check(eceBtech.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").AllocatedSeats == 12
    && eceBtech.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").OverFilledSeats == 3
    && eceBtech.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").AvailableSeats == 0
    && eceBtech.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").FilledPercentage == 125m
    && eceBtech.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").RemainingPercentage == 0m
    && eceBtech.ManagementQuotaPercentage == 20m
    && eceBtech.TotalManagementSeats == 12
    && eceBtech.FilledManagementSeats == 15
    && eceBtech.AvailableManagementSeats == 0
    && eceBtech.FilledPercentage == 125m
    && eceBtech.OverFilledSeats == 3,
    "ECE BTECH Management: 60*20%=12 allocated, 15 filled -> 0 available, 3 overfilled, 125% filled, 0% remaining");
Check(ecePg.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").AllocatedSeats == 18
    && ecePg.Quotas.Single(q => q.QuotaCode == "MANAGEMENT").AvailableSeats == 13
    && ecePg.TotalManagementSeats == 18
    && ecePg.AvailableManagementSeats == 13,
    "ECE PG Management: 60*30%=18 allocated separately from BTECH");
Check(eceBtech.Quotas.Single(q => q.QuotaCode == "TFWS").AllocatedSeats == 3
    && eceBtech.Quotas.Single(q => q.QuotaCode == "TFWS").FilledSeats == 2
    && eceBtech.Quotas.Single(q => q.QuotaCode == "TFWS").AvailableSeats == 1,
    "Custom quota category TFWS is allocated and tracked");

// Summary overall Management Quota % excludes unconfigured CVE (60) so (60*20 + 60*30)/120 = 25%, NOT diluted to 30/180 = 16.67%
Check(configuredDashboard.Summary.ManagementQuotaPercentage == 25m,
    "Overall Management Quota % (25%) excludes unconfigured departments/branches rather than treating them as 0%");

// 6b. Year-specific override vs year 0 fallback
var yearConfigs = new List<SeatQuotaMatrixRules.QuotaConfigSourceRow>
{
    new() { DepartmentId = 61, CourseId = 11, BranchId = 52, AcademicYearId = 0, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 15m, DisplayOrder = 20, IsActive = true },
    new() { DepartmentId = 61, CourseId = 11, BranchId = 52, AcademicYearId = 71, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 25m, DisplayOrder = 20, IsActive = true },
};
var y70 = SeatQuotaMatrixRules.BuildDashboard(118, 70, "2026-27", new[] { departments[2] }, branches.Where(b => b.DepartmentId == 61).ToList(), yearConfigs, Array.Empty<SeatQuotaMatrixRules.AdmissionQuotaCountRow>());
var y71 = SeatQuotaMatrixRules.BuildDashboard(118, 71, "2027-28", new[] { departments[2] }, branches.Where(b => b.DepartmentId == 61).ToList(), yearConfigs, Array.Empty<SeatQuotaMatrixRules.AdmissionQuotaCountRow>());
Check(y70.Departments.Single().Branches.Single(b => b.BranchId == 52).Quotas.Single().AllocatedSeats == 9,
    "Academic year 70 falls back to year-0 default (15% of 60 = 9)");
Check(y71.Departments.Single().Branches.Single(b => b.BranchId == 52).Quotas.Single().AllocatedSeats == 15,
    "Academic year 71 uses year-specific override (25% of 60 = 15)");

// 8. Validation rejects > 100% total, out-of-range percentage, duplicate codes
Reject(() => SeatQuotaMatrixRules.ValidateMatrixEntries(new[]
{
    new QuotaPercentageEntryRequest { QuotaCode = "GOVT_CONVENER", QuotaPercentage = 70m },
    new QuotaPercentageEntryRequest { QuotaCode = "MANAGEMENT", QuotaPercentage = 35m },
}), "Rejects combined active quota percentage exceeding 100%");

Reject(() => SeatQuotaMatrixRules.ValidateMatrixEntries(new[]
{
    new QuotaPercentageEntryRequest { QuotaCode = "MANAGEMENT", QuotaPercentage = -1m },
}), "Rejects negative quota percentage");

Reject(() => SeatQuotaMatrixRules.ValidateMatrixEntries(new[]
{
    new QuotaPercentageEntryRequest { QuotaCode = "MANAGEMENT", QuotaPercentage = 101m },
}), "Rejects quota percentage over 100%");

Reject(() => SeatQuotaMatrixRules.ValidateMatrixEntries(new[]
{
    new QuotaPercentageEntryRequest { QuotaCode = "Management", QuotaPercentage = 10m },
    new QuotaPercentageEntryRequest { QuotaCode = "MGMT", QuotaPercentage = 10m },
}), "Rejects duplicate quota aliases in same scope");

var floorSeats = SeatQuotaMatrixRules.AllocateSeatsFloor(60, 33.33m);
Check(floorSeats == 19, "FLOOR rounding allocates whole seats conservatively (60 * 33.33% = 19.998 -> 19)");

// 10 & 11 & 14. SQL exclusion, distinct student, tenant isolation, and permission middleware contracts
Check(FeeCollectionRepository.ActiveCourseDepartmentsSql.Contains("d.college_id = @CollegeId", StringComparison.Ordinal),
    "Departments query enforces tenant isolation");
Check(FeeCollectionRepository.ActiveCourseBranchesSql.Contains("b.intake_capacity AS IntakeCapacity", StringComparison.Ordinal)
    && !FeeCollectionRepository.ActiveCourseBranchesSql.Contains("sections", StringComparison.OrdinalIgnoreCase),
    "Sanctioned intake comes from branches.intake_capacity and never sections.capacity");
Check(FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("COUNT(DISTINCT s.student_id)", StringComparison.Ordinal),
    "Filled seats count DISTINCT student_id to prevent duplicates");
Check(FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("sa.IsDeleted = 0", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("sa.IsActive = 1", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("sa.IsRejected = 0", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("sa.CancelledAt IS NULL", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("sa.WithdrawnAt IS NULL", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("IN ('APPROVED', 'ADMITTED')", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("s.deleted_at IS NULL", StringComparison.Ordinal)
    && FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("s.status = 1", StringComparison.Ordinal),
    "Admission query excludes pending/draft/rejected/cancelled/withdrawn/inactive/deleted admissions and inactive students");
Check(!FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("AdmissionType", StringComparison.Ordinal)
    && !FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("%manage%", StringComparison.OrdinalIgnoreCase),
    "Admission query uses explicit AdmissionQuota without AdmissionType fallback or loose %manage% matching");
Check(FeeCollectionRepository.ApprovedEnrolledAdmissionCountsSql.Contains("COALESCE(s.college_id, sa.AcademicCollegeId) = @CollegeId", StringComparison.Ordinal),
    "Admission query enforces college tenant isolation");

var moduleResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveModule", BindingFlags.NonPublic | BindingFlags.Static)!;
var actionResolver = typeof(ModulePermissionMiddleware).GetMethod("ResolveAction", BindingFlags.NonPublic | BindingFlags.Static)!;
Check((string?)moduleResolver.Invoke(null, new object[] { "/api/v1/fee-collection/management-quota" }) == "fees",
    "GET management-quota route maps to fees module");
Check((string?)actionResolver.Invoke(null, new object[] { "GET", "/api/v1/fee-collection/management-quota" }) == "view",
    "GET management-quota requires fees.view");
Check((string?)moduleResolver.Invoke(null, new object[] { "/api/v1/fee-collection/management-quota/matrix" }) == "fees",
    "PUT management-quota/matrix route maps to fees module");
Check((string?)actionResolver.Invoke(null, new object[] { "PUT", "/api/v1/fee-collection/management-quota/matrix" }) == "edit",
    "PUT management-quota/matrix requires fees.edit");

// Service validation checks for combined IntakeCapacity / ManagementQuotaPercentage updates
var serviceType = typeof(FeeCollectionService);
var stubRepo = System.Runtime.CompilerServices.RuntimeHelpers.GetUninitializedObject(typeof(FeeCollectionRepository)) as FeeCollectionRepository;
// Validate argument rejection before hitting repository
var ctor = serviceType.GetConstructors().Single();
var service = (FeeCollectionService)ctor.Invoke(new object?[] { stubRepo!, Microsoft.Extensions.Logging.Abstractions.NullLogger<FeeCollectionService>.Instance });
Reject(() => service.UpsertManagementQuotaConfigAsync(118, new UpdateManagementQuotaConfigRequest { DepartmentId = 53 }, 2).GetAwaiter().GetResult(),
    "Service rejects update when neither IntakeCapacity nor ManagementQuotaPercentage is provided");
Reject(() => service.UpsertManagementQuotaConfigAsync(118, new UpdateManagementQuotaConfigRequest { DepartmentId = 53, IntakeCapacity = 200 }, 2).GetAwaiter().GetResult(),
    "Service requires BranchId when updating IntakeCapacity");

// 15. Department-level configuration must NOT cascade to unrelated branches (e.g., CSE BTECH 20% vs CSE PG 112 unconfigured)
var cseBranchesOnly = branches.Where(b => b.DepartmentId == 53).ToList();
var cseDeptOnly = new[] { departments.Single(d => d.DepartmentCode == "CSE") };
var cseBtech200 = new List<SeatQuotaMatrixRules.BranchSourceRow>
{
    new() { BranchId = 41, DepartmentId = 53, CourseId = 11, BranchCode = "CSE", BranchName = "CSE", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = 200 },
    new() { BranchId = 53, DepartmentId = 53, CourseId = 12, BranchCode = "112", BranchName = "CSE", CourseCode = "PG", CourseName = "M.Tech", CourseType = "PG", IntakeCapacity = null },
};
var deptLeakConfigs = new List<SeatQuotaMatrixRules.QuotaConfigSourceRow>
{
    // Legacy/department-level row that previously polluted every branch in CSE
    new() { DepartmentId = 53, CourseId = 0, BranchId = 0, AcademicYearId = 70, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 20m, DisplayOrder = 20, IsActive = true },
    // Explicit branch-specific config only for CSE BTECH (branch 41)
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AcademicYearId = 70, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 20m, DisplayOrder = 20, IsActive = true },
};
var cseAdmissions = new List<SeatQuotaMatrixRules.AdmissionQuotaCountRow>
{
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AdmissionQuota = "Management", StudentCount = 12 },
};
var cseNoCascade = SeatQuotaMatrixRules.BuildDashboard(118, 70, "2026-27", cseDeptOnly, cseBtech200, deptLeakConfigs, cseAdmissions);
var cseBtechBranch = cseNoCascade.Departments.Single().Branches.Single(b => b.BranchId == 41);
var csePgBranch = cseNoCascade.Departments.Single().Branches.Single(b => b.BranchId == 53);

Check(cseBtechBranch.ResolvedConfigScope == "BRANCH_YEAR"
    && cseBtechBranch.IsQuotaConfigured
    && cseBtechBranch.ManagementQuotaPercentage == 20m
    && cseBtechBranch.TotalManagementSeats == 40
    && cseBtechBranch.FilledManagementSeats == 12
    && cseBtechBranch.FilledPercentage == 30m
    && cseBtechBranch.AvailableManagementSeats == 28,
    "Branch-specific CSE BTECH resolves 200 intake, 20%, 40 seats, 12 filled, 30%, 28 available");

Check(csePgBranch.ResolvedConfigScope == "UNCONFIGURED"
    && !csePgBranch.IsQuotaConfigured
    && csePgBranch.ManagementQuotaPercentage == null
    && csePgBranch.TotalManagementSeats == 0
    && csePgBranch.FilledManagementSeats == 0
    && csePgBranch.AvailableManagementSeats == 0,
    "Department-level configuration does NOT cascade to unrelated CSE PG 112 branch");

var deptOnlyLeakDashboard = SeatQuotaMatrixRules.BuildDashboard(
    118,
    70,
    "2026-27",
    cseDeptOnly,
    cseBranchesOnly,
    new[] { deptLeakConfigs[0] },
    Array.Empty<SeatQuotaMatrixRules.AdmissionQuotaCountRow>());
Check(deptOnlyLeakDashboard.Departments.Single().Branches.All(b => !b.IsQuotaConfigured && b.ManagementQuotaPercentage == null),
    "Department-level row alone never configures any branch under that department");

// Academic-year isolation: year 70 branch config does not leak into year 71 when no year-0 default exists
var cseOtherYear = SeatQuotaMatrixRules.BuildDashboard(118, 71, "2027-28", cseDeptOnly, cseBtech200, deptLeakConfigs, Array.Empty<SeatQuotaMatrixRules.AdmissionQuotaCountRow>());
Check(cseOtherYear.Departments.Single().Branches.All(b => !b.IsQuotaConfigured && b.ManagementQuotaPercentage == null),
    "Academic-year-specific branch config for year 70 does not leak into year 71");

// Cross-college and globally shared branch update rejection SQL checks
Check(FeeCollectionRepository.ValidateBranchScopeSql.Contains("c.college_id = @CollegeId", StringComparison.Ordinal)
    && !FeeCollectionRepository.ValidateBranchScopeSql.Contains("c.college_id IS NULL", StringComparison.Ordinal)
    && FeeCollectionRepository.ValidateBranchScopeSql.Contains("d.college_id = @CollegeId", StringComparison.Ordinal)
    && FeeCollectionRepository.ValidateBranchScopeSql.Contains("d.department_id = @DepartmentId", StringComparison.Ordinal),
    "Branch validation query rejects other-college and globally shared (college_id IS NULL) courses/branches");
Check(FeeCollectionRepository.UpdateBranchIntakeSql.Contains("c.college_id = @CollegeId", StringComparison.Ordinal)
    && FeeCollectionRepository.UpdateBranchIntakeSql.Contains("d.college_id = @CollegeId", StringComparison.Ordinal)
    && FeeCollectionRepository.UpdateBranchIntakeSql.Contains("d.department_id = @DepartmentId", StringComparison.Ordinal)
    && FeeCollectionRepository.UpdateBranchIntakeSql.Contains("b.course_id = @CourseId", StringComparison.Ordinal),
    "Branch intake update statement enforces college, department, and course ownership");
Check(FeeCollectionRepository.ValidateAcademicYearScopeSql.Contains("college_id = @CollegeId", StringComparison.Ordinal)
    && !FeeCollectionRepository.ValidateAcademicYearScopeSql.Contains("college_id IS NULL", StringComparison.Ordinal)
    && FeeCollectionRepository.ValidateCourseScopeSql.Contains("c.college_id = @CollegeId", StringComparison.Ordinal)
    && !FeeCollectionRepository.ValidateCourseScopeSql.Contains("c.college_id IS NULL", StringComparison.Ordinal),
    "Course and academic-year scope validation reject globally shared or cross-college records");

// 16. Explicit 0% configuration vs Intake-only vs non-Management quota vs unconfigured year
var zeroAndMixedConfigs = new List<SeatQuotaMatrixRules.QuotaConfigSourceRow>
{
    new() { DepartmentId = 53, CourseId = 11, BranchId = 41, AcademicYearId = 70, QuotaCode = "MANAGEMENT", QuotaLabel = "Management", QuotaPercentage = 0m, DisplayOrder = 20, IsActive = true },
    new() { DepartmentId = 56, CourseId = 11, BranchId = 51, AcademicYearId = 70, QuotaCode = "GOVT_CONVENER", QuotaLabel = "Government / Convener", QuotaPercentage = 70m, DisplayOrder = 10, IsActive = true },
};
var intakeOnlyBranchList = new List<SeatQuotaMatrixRules.BranchSourceRow>
{
    new() { BranchId = 41, DepartmentId = 53, CourseId = 11, BranchCode = "CSE", BranchName = "CSE", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = 200 },
    new() { BranchId = 53, DepartmentId = 53, CourseId = 12, BranchCode = "112", BranchName = "CSE", CourseCode = "PG", CourseName = "M.Tech", CourseType = "PG", IntakeCapacity = 60 },
    new() { BranchId = 51, DepartmentId = 56, CourseId = 11, BranchCode = "ECE-SS", BranchName = "Signals", CourseCode = "BTECH", CourseName = "B.Tech", CourseType = "BTECH", IntakeCapacity = 60 },
};
var zeroAndMixedDash = SeatQuotaMatrixRules.BuildDashboard(
    118, 70, "2026-27",
    new[] { departments.Single(d => d.DepartmentCode == "CSE"), departments.Single(d => d.DepartmentCode == "ECE") },
    intakeOnlyBranchList,
    zeroAndMixedConfigs,
    Array.Empty<SeatQuotaMatrixRules.AdmissionQuotaCountRow>());
var cseZero = zeroAndMixedDash.Departments.Single(d => d.DepartmentCode == "CSE").Branches.Single(b => b.BranchId == 41);
var csePgIntakeOnly = zeroAndMixedDash.Departments.Single(d => d.DepartmentCode == "CSE").Branches.Single(b => b.BranchId == 53);
var eceGovtOnly = zeroAndMixedDash.Departments.Single(d => d.DepartmentCode == "ECE").Branches.Single(b => b.BranchId == 51);
Check(cseZero.IsQuotaConfigured && cseZero.ResolvedConfigScope == "BRANCH_YEAR" && cseZero.ManagementQuotaPercentage == 0m && cseZero.TotalManagementSeats == 0,
    "Explicit 0% Management Quota configuration resolves as configured (0%) rather than null");
Check(!csePgIntakeOnly.IsQuotaConfigured && csePgIntakeOnly.ResolvedConfigScope == "UNCONFIGURED" && csePgIntakeOnly.ManagementQuotaPercentage == null,
    "Intake-only branch (Intake=60, no quota config) remains UNCONFIGURED with null ManagementQuotaPercentage");
Check(eceGovtOnly.IsQuotaConfigured && eceGovtOnly.ManagementQuotaPercentage == null,
    "Branch with only non-Management quota configured keeps ManagementQuotaPercentage == null");

// 17. Silent-fallback guard in UpsertManagementQuotaConfigAsync + HTTP 409 mapping
void RejectConflict(Action action, string name)
{
    try { action(); }
    catch (InvalidOperationException) { Check(true, name); return; }
    throw new Exception("FAIL: expected InvalidOperationException: " + name);
}

RejectConflict(
    () => FeeCollectionRepository.ResolveConfigStorageTarget(hasSeatMatrixTable: false, hasLegacyConfigTable: true, scopeCourseId: 42, scopeBranchId: 41),
    "Branch scope (CourseId=42, BranchId=41) rejects fallback to legacy department_quota_configs when matrix table is missing");
RejectConflict(
    () => FeeCollectionRepository.ResolveConfigStorageTarget(hasSeatMatrixTable: false, hasLegacyConfigTable: true, scopeCourseId: 42, scopeBranchId: 0),
    "Course scope (CourseId=42, BranchId=0) rejects fallback to legacy department_quota_configs when matrix table is missing");
RejectConflict(
    () => FeeCollectionRepository.ResolveConfigStorageTarget(hasSeatMatrixTable: false, hasLegacyConfigTable: true, scopeCourseId: 0, scopeBranchId: 41),
    "Branch-only scope (CourseId=0, BranchId=41) rejects fallback to legacy department_quota_configs when matrix table is missing");
Check(
    FeeCollectionRepository.ResolveConfigStorageTarget(hasSeatMatrixTable: false, hasLegacyConfigTable: true, scopeCourseId: 0, scopeBranchId: 0)
        == FeeCollectionRepository.QuotaStorageTarget.LegacyDepartmentConfig,
    "Department-level scope (CourseId=0, BranchId=0) preserves legacy department_quota_configs saving");
Check(
    FeeCollectionRepository.ResolveConfigStorageTarget(hasSeatMatrixTable: true, hasLegacyConfigTable: true, scopeCourseId: 42, scopeBranchId: 41)
        == FeeCollectionRepository.QuotaStorageTarget.MultiQuotaSeatMatrix,
    "Branch scope uses MultiQuotaSeatMatrix when department_quota_seat_matrix exists");

var httpCtx = new Microsoft.AspNetCore.Http.DefaultHttpContext();
httpCtx.Response.Body = new MemoryStream();
var middleware = new ExceptionMiddleware(
    _ =>
    {
        FeeCollectionRepository.ResolveConfigStorageTarget(false, true, 42, 41);
        return Task.CompletedTask;
    },
    Microsoft.Extensions.Logging.Abstractions.NullLogger<ExceptionMiddleware>.Instance);
middleware.InvokeAsync(httpCtx).GetAwaiter().GetResult();
httpCtx.Response.Body.Position = 0;
var bodyText = new StreamReader(httpCtx.Response.Body).ReadToEnd();
Check(httpCtx.Response.StatusCode == 409 && bodyText.Contains("20261228_DepartmentMultiQuotaSeatMatrix.sql", StringComparison.Ordinal),
    "Missing matrix table for branch/course scope maps to HTTP 409 with migration-required message");

Console.WriteLine($"{checks} multi-quota seat matrix, validation, exclusion, rounding, and tenant isolation checks passed.");
