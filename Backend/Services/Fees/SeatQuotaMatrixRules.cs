using System.Text.RegularExpressions;
using BTech.DTOs.Fees;

namespace BTech.Services.Fees;

public static class SeatQuotaMatrixRules
{
    public const string RoundingMethodFloor = "FLOOR";
    public const string RoundingDescription =
        "Allocated seats per quota category use FLOOR(Sanctioned Intake × Quota % / 100) so whole-seat allocations never exceed sanctioned intake.";

    public const string GovtConvenerCode = "GOVT_CONVENER";
    public const string ManagementCode = "MANAGEMENT";
    public const string NriCode = "NRI";
    public const string NriSponsoredCode = "NRI_SPONSORED";
    public const string InstitutionalCode = "INSTITUTIONAL";
    public const string OtherCode = "OTHER";
    public const string UnspecifiedCode = "UNSPECIFIED";

    public static readonly IReadOnlyList<QuotaCategoryDefinitionDto> StandardCatalog =
    [
        new() { QuotaCode = GovtConvenerCode, QuotaLabel = "Government / Convener", DisplayOrder = 10, IsStandard = true },
        new() { QuotaCode = ManagementCode, QuotaLabel = "Management", DisplayOrder = 20, IsStandard = true },
        new() { QuotaCode = NriCode, QuotaLabel = "NRI", DisplayOrder = 30, IsStandard = true },
        new() { QuotaCode = NriSponsoredCode, QuotaLabel = "NRI Sponsored", DisplayOrder = 40, IsStandard = true },
        new() { QuotaCode = InstitutionalCode, QuotaLabel = "Institutional", DisplayOrder = 50, IsStandard = true },
        new() { QuotaCode = OtherCode, QuotaLabel = "Other", DisplayOrder = 60, IsStandard = true },
    ];

    private static readonly Dictionary<string, QuotaCategoryDefinitionDto> StandardByCode =
        StandardCatalog.ToDictionary(x => x.QuotaCode, StringComparer.OrdinalIgnoreCase);

    private static readonly Dictionary<string, string> ExplicitQuotaAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["GOVT_CONVENER"] = GovtConvenerCode,
        ["GOVERNMENT / CONVENER"] = GovtConvenerCode,
        ["GOVERNMENT/CONVENER"] = GovtConvenerCode,
        ["GOVT / CONVENER"] = GovtConvenerCode,
        ["GOVT/CONVENER"] = GovtConvenerCode,
        ["GOVERNMENT"] = GovtConvenerCode,
        ["CONVENER"] = GovtConvenerCode,
        ["GOVT"] = GovtConvenerCode,

        ["MANAGEMENT"] = ManagementCode,
        ["MANAGEMENT QUOTA"] = ManagementCode,
        ["MGMT"] = ManagementCode,
        ["MGMT QUOTA"] = ManagementCode,

        ["NRI"] = NriCode,
        ["N.R.I"] = NriCode,
        ["N.R.I."] = NriCode,

        ["NRI_SPONSORED"] = NriSponsoredCode,
        ["NRI SPONSORED"] = NriSponsoredCode,
        ["NRI-SPONSORED"] = NriSponsoredCode,

        ["INSTITUTIONAL"] = InstitutionalCode,
        ["INSTITUTIONAL QUOTA"] = InstitutionalCode,
        ["INSTITUTE"] = InstitutionalCode,

        ["OTHER"] = OtherCode,
        ["OTHERS"] = OtherCode,
    };

    public static string SanitizeCustomCode(string raw)
    {
        var collapsed = Regex.Replace((raw ?? string.Empty).Trim().ToUpperInvariant(), @"[^A-Z0-9]+", "_").Trim('_');
        return collapsed;
    }

    public static (string QuotaCode, string QuotaLabel, int DisplayOrder, bool IsStandard) NormalizeQuotaCategory(
        string? rawCodeOrLabel,
        string? explicitLabel = null,
        int? displayOrder = null)
    {
        var codeCandidate = (rawCodeOrLabel ?? string.Empty).Trim();
        var labelCandidate = (explicitLabel ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(codeCandidate) && string.IsNullOrWhiteSpace(labelCandidate))
            throw new ArgumentException("QuotaCode is required.");

        if (ExplicitQuotaAliases.TryGetValue(codeCandidate, out var standardCode) ||
            (!string.IsNullOrWhiteSpace(labelCandidate) && ExplicitQuotaAliases.TryGetValue(labelCandidate, out standardCode)))
        {
            var std = StandardByCode[standardCode];
            return (std.QuotaCode, std.QuotaLabel, displayOrder ?? std.DisplayOrder, true);
        }

        var sanitized = SanitizeCustomCode(codeCandidate);
        if (string.IsNullOrWhiteSpace(sanitized))
            sanitized = SanitizeCustomCode(labelCandidate);

        if (string.IsNullOrWhiteSpace(sanitized) || sanitized.Length > 50)
            throw new ArgumentException($"Invalid quota code '{rawCodeOrLabel}'.");

        if (sanitized.Equals(UnspecifiedCode, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("UNSPECIFIED is reserved for admissions without a mapped quota.");

        if (StandardByCode.TryGetValue(sanitized, out var mappedStd))
            return (mappedStd.QuotaCode, mappedStd.QuotaLabel, displayOrder ?? mappedStd.DisplayOrder, true);

        var finalLabel = !string.IsNullOrWhiteSpace(labelCandidate)
            ? labelCandidate
            : codeCandidate;
        if (finalLabel.Length > 100)
            finalLabel = finalLabel[..100];

        return (sanitized, finalLabel, displayOrder ?? 100, false);
    }

    /// <summary>
    /// Maps studentadmissions.AdmissionQuota explicitly without using AdmissionType fallback.
    /// Null or blank AdmissionQuota maps to UNSPECIFIED so non-management students are never misclassified.
    /// </summary>
    public static (string QuotaCode, string QuotaLabel, int DisplayOrder, bool IsStandard, bool IsUnspecified) MapAdmissionQuota(
        string? admissionQuota,
        IReadOnlyDictionary<string, QuotaCategoryDefinitionDto>? customCatalogByLabel = null)
    {
        var trimmed = (admissionQuota ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return (UnspecifiedCode, "Not Specified", 999, false, true);

        if (ExplicitQuotaAliases.TryGetValue(trimmed, out var stdCode))
        {
            var std = StandardByCode[stdCode];
            return (std.QuotaCode, std.QuotaLabel, std.DisplayOrder, true, false);
        }

        if (customCatalogByLabel != null && customCatalogByLabel.TryGetValue(trimmed, out var customByLabel))
            return (customByLabel.QuotaCode, customByLabel.QuotaLabel, customByLabel.DisplayOrder, customByLabel.IsStandard, false);

        var sanitized = SanitizeCustomCode(trimmed);
        if (string.IsNullOrWhiteSpace(sanitized))
            return (UnspecifiedCode, "Not Specified", 999, false, true);

        if (StandardByCode.TryGetValue(sanitized, out var stdMatch))
            return (stdMatch.QuotaCode, stdMatch.QuotaLabel, stdMatch.DisplayOrder, true, false);

        if (customCatalogByLabel != null && customCatalogByLabel.TryGetValue(sanitized, out var customByCode))
            return (customByCode.QuotaCode, customByCode.QuotaLabel, customByCode.DisplayOrder, customByCode.IsStandard, false);

        var label = trimmed.Length > 100 ? trimmed[..100] : trimmed;
        return (sanitized, label, 100, false, false);
    }

    public static List<ValidatedQuotaEntry> ValidateMatrixEntries(IEnumerable<QuotaPercentageEntryRequest> entries)
    {
        if (entries == null)
            throw new ArgumentException("Quota configuration entries are required.");

        var normalized = new List<ValidatedQuotaEntry>();
        var seenCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var entry in entries)
        {
            if (entry.QuotaPercentage < 0m || entry.QuotaPercentage > 100m)
                throw new ArgumentException($"Quota percentage for '{entry.QuotaCode}' must be between 0 and 100.");

            var (code, label, order, _) = NormalizeQuotaCategory(entry.QuotaCode, entry.QuotaLabel, entry.DisplayOrder);
            if (!seenCodes.Add(code))
                throw new ArgumentException($"Duplicate quota category '{code}' is not allowed in the same scope.");

            var rounded = decimal.Round(entry.QuotaPercentage, 2, MidpointRounding.AwayFromZero);
            normalized.Add(new ValidatedQuotaEntry(code, label, rounded, order, entry.IsActive));
        }

        var activeTotal = normalized.Where(x => x.IsActive).Sum(x => x.QuotaPercentage);
        if (activeTotal > 100.00m)
            throw new ArgumentException($"Combined active quota percentage cannot exceed 100%. Submitted total is {activeTotal:0.##}%.");

        return normalized;
    }

    public static int AllocateSeatsFloor(int intakeCapacity, decimal quotaPercentage)
    {
        if (intakeCapacity <= 0 || quotaPercentage <= 0m)
            return 0;

        return (int)Math.Floor(intakeCapacity * quotaPercentage / 100m);
    }

    public static (int AvailableSeats, int OverFilledSeats, decimal FilledPercentage, decimal RemainingPercentage) ComputeSeatMetrics(
        int allocatedSeats,
        int filledSeats)
    {
        var safeAllocated = Math.Max(0, allocatedSeats);
        var safeFilled = Math.Max(0, filledSeats);
        var available = safeAllocated > 0 ? Math.Max(0, safeAllocated - safeFilled) : 0;
        var overFilled = Math.Max(0, safeFilled - safeAllocated);
        var filledPct = safeAllocated > 0
            ? Math.Round(safeFilled * 100m / safeAllocated, 2, MidpointRounding.AwayFromZero)
            : 0m;
        var remainingPct = safeAllocated > 0
            ? Math.Round(Math.Max(0m, 100m - filledPct), 2, MidpointRounding.AwayFromZero)
            : 0m;
        return (available, overFilled, filledPct, remainingPct);
    }

    public static ManagementQuotaDashboardDto BuildDashboard(
        long collegeId,
        long? requestedAcademicYearId,
        string? academicYearName,
        IReadOnlyList<DepartmentSourceRow> departments,
        IReadOnlyList<BranchSourceRow> branches,
        IReadOnlyList<QuotaConfigSourceRow> configs,
        IReadOnlyList<AdmissionQuotaCountRow> admissionCounts)
    {
        var targetYearId = requestedAcademicYearId.HasValue && requestedAcademicYearId.Value > 0
            ? requestedAcademicYearId.Value
            : 0L;

        // Build full quota catalog combining standards + any custom configured categories.
        var catalogByCode = StandardCatalog.ToDictionary(
            x => x.QuotaCode,
            x => new QuotaCategoryDefinitionDto
            {
                QuotaCode = x.QuotaCode,
                QuotaLabel = x.QuotaLabel,
                DisplayOrder = x.DisplayOrder,
                IsStandard = true
            },
            StringComparer.OrdinalIgnoreCase);

        var customLookup = new Dictionary<string, QuotaCategoryDefinitionDto>(StringComparer.OrdinalIgnoreCase);
        foreach (var cfg in configs)
        {
            var (code, label, order, isStandard) = NormalizeQuotaCategory(cfg.QuotaCode, cfg.QuotaLabel, cfg.DisplayOrder);
            if (!catalogByCode.ContainsKey(code))
            {
                var def = new QuotaCategoryDefinitionDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStandard
                };
                catalogByCode[code] = def;
                customLookup[code] = def;
                customLookup[label] = def;
            }
        }

        // Index active configs matching requested year or fallback year 0.
        var eligibleConfigs = configs
            .Where(c => c.IsActive && (c.AcademicYearId == targetYearId || c.AcademicYearId == 0))
            .ToList();

        var branchesByDept = branches
            .GroupBy(b => b.DepartmentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var admissionsByDept = admissionCounts
            .GroupBy(a => a.DepartmentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var deptDtos = new List<DepartmentManagementQuotaDto>(departments.Count);
        var collegeWarnings = new List<SeatMatrixWarningDto>();

        foreach (var dept in departments)
        {
            var deptBranches = branchesByDept.TryGetValue(dept.DepartmentId, out var bList) ? bList : new List<BranchSourceRow>();
            var deptAdmissions = admissionsByDept.TryGetValue(dept.DepartmentId, out var aList) ? aList : new List<AdmissionQuotaCountRow>();
            var deptConfigs = eligibleConfigs.Where(c => c.DepartmentId == dept.DepartmentId).ToList();

            var branchIdsInDept = deptBranches.Select(b => b.BranchId).ToHashSet();
            var branchDtos = new List<BranchQuotaMatrixDto>(deptBranches.Count);
            var deptWarnings = new List<SeatMatrixWarningDto>();

            foreach (var branch in deptBranches)
            {
                var branchAdmissions = deptAdmissions.Where(a => a.BranchId == branch.BranchId).ToList();
                var branchDto = BuildBranchDto(
                    branch,
                    targetYearId,
                    deptConfigs,
                    branchAdmissions,
                    catalogByCode,
                    customLookup);
                branchDtos.Add(branchDto);
            }

            // Capture any department admissions whose BranchId is null or not matched to an active branch.
            var orphanAdmissions = deptAdmissions
                .Where(a => !a.BranchId.HasValue || !branchIdsInDept.Contains(a.BranchId.Value))
                .ToList();

            var branchCount = deptBranches.Count;
            var branchesWithIntakeCount = deptBranches.Count(b => b.IntakeCapacity.HasValue);
            var missingBranches = deptBranches
                .Where(b => !b.IntakeCapacity.HasValue)
                .Select(b => string.IsNullOrWhiteSpace(b.CourseCode) ? b.BranchCode : $"{b.BranchCode} ({b.CourseCode})")
                .ToList();
            var missingCount = missingBranches.Count;

            var intakeStatus = branchCount == 0
                ? "NO_BRANCHES"
                : missingCount == 0
                    ? "COMPLETE"
                    : branchesWithIntakeCount > 0
                        ? "PARTIAL"
                        : "NOT_CONFIGURED";

            var confirmedTotalIntake = deptBranches
                .Where(b => b.IntakeCapacity.HasValue)
                .Sum(b => Math.Max(0, b.IntakeCapacity!.Value));

            if (intakeStatus == "NO_BRANCHES")
            {
                deptWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "NO_ACTIVE_BRANCHES",
                    ScopeType = "DEPARTMENT",
                    DepartmentId = dept.DepartmentId,
                    Message = $"{dept.DepartmentCode} has no active course branches configured."
                });
            }
            else if (intakeStatus == "PARTIAL")
            {
                deptWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "PARTIAL_BRANCH_INTAKE",
                    ScopeType = "DEPARTMENT",
                    DepartmentId = dept.DepartmentId,
                    Message = $"{dept.DepartmentCode} intake is partially configured ({branchesWithIntakeCount}/{branchCount} branches). Missing intake_capacity on: {string.Join(", ", missingBranches)}."
                });
            }
            else if (intakeStatus == "NOT_CONFIGURED")
            {
                deptWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "MISSING_BRANCH_INTAKE",
                    ScopeType = "DEPARTMENT",
                    DepartmentId = dept.DepartmentId,
                    Message = $"{dept.DepartmentCode} has NULL intake_capacity on all active branches: {string.Join(", ", missingBranches)}."
                });
            }

            // Determine department-level resolved configs if no branches exist so pre-branch configuration can still be inspected.
            var resolvedDeptFallback = branchDtos.Count == 0
                ? ResolveConfigScope(deptConfigs, 0, 0, targetYearId)
                : (ScopeLabel: "UNCONFIGURED", Entries: new List<QuotaConfigSourceRow>());

            var configScopeType = branchDtos.Count == 0
                ? (resolvedDeptFallback.Entries.Count > 0 ? "DEPARTMENT" : "UNCONFIGURED")
                : ClassifyDepartmentConfigScope(branchDtos);

            // Aggregate quotas at department level across all branches (+ orphan admissions if any).
            var deptQuotaMap = AggregateDepartmentQuotas(
                branchDtos,
                orphanAdmissions,
                resolvedDeptFallback.Entries,
                catalogByCode,
                customLookup);

            var deptQuotas = deptQuotaMap.Values
                .OrderBy(q => q.DisplayOrder)
                .ThenBy(q => q.QuotaLabel, StringComparer.OrdinalIgnoreCase)
                .ToList();

            var mgmtQuota = deptQuotas.FirstOrDefault(q => q.QuotaCode.Equals(ManagementCode, StringComparison.OrdinalIgnoreCase));
            var mgmtAllocated = mgmtQuota?.AllocatedSeats ?? 0;
            var mgmtFilled = mgmtQuota?.FilledSeats ?? 0;
            var (mgmtAvail, mgmtOver, mgmtFilledPct, mgmtRemPct) = ComputeSeatMetrics(mgmtAllocated, mgmtFilled);

            var totalAllocated = deptQuotas.Sum(q => q.AllocatedSeats);
            var totalFilledQuota = deptQuotas.Sum(q => q.FilledSeats);
            var totalAvailQuota = deptQuotas.Sum(q => q.AvailableSeats);
            var totalOverQuota = deptQuotas.Sum(q => q.OverFilledSeats);
            var unspecifiedCount = deptQuotas.FirstOrDefault(q => q.IsUnspecified)?.FilledSeats ?? 0;

            var isAnyQuotaConfigured = branchDtos.Count > 0
                ? branchDtos.Any(b => b.IsQuotaConfigured)
                : resolvedDeptFallback.Entries.Count > 0;

            decimal? deptConfiguredPctSum = ComputeDepartmentConfiguredPercentageSum(branchDtos, resolvedDeptFallback.Entries);
            if (deptConfiguredPctSum is > 100.00m)
            {
                deptWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "error",
                    Code = "INVALID_QUOTA_TOTAL",
                    ScopeType = "DEPARTMENT",
                    DepartmentId = dept.DepartmentId,
                    Message = $"{dept.DepartmentCode} combined active quota percentages exceed 100% ({deptConfiguredPctSum:0.##}%)."
                });
            }

            if (!isAnyQuotaConfigured)
            {
                deptWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "UNCONFIGURED_QUOTA",
                    ScopeType = "DEPARTMENT",
                    DepartmentId = dept.DepartmentId,
                    Message = $"No quota seat matrix percentages are configured for {dept.DepartmentCode}."
                });
            }

            foreach (var q in deptQuotas)
            {
                if (q.IsUnspecified && q.FilledSeats > 0)
                {
                    deptWarnings.Add(new SeatMatrixWarningDto
                    {
                        Severity = "warning",
                        Code = "UNSPECIFIED_ADMISSION_QUOTA",
                        ScopeType = "DEPARTMENT",
                        DepartmentId = dept.DepartmentId,
                        QuotaCode = q.QuotaCode,
                        Message = $"{dept.DepartmentCode} has {q.FilledSeats} approved/enrolled student(s) with no AdmissionQuota specified."
                    });
                    continue;
                }

                if (q.FilledSeats > 0 && q.AllocatedSeats == 0)
                {
                    deptWarnings.Add(new SeatMatrixWarningDto
                    {
                        Severity = "warning",
                        Code = "FILLED_WITHOUT_ALLOCATION",
                        ScopeType = "DEPARTMENT",
                        DepartmentId = dept.DepartmentId,
                        QuotaCode = q.QuotaCode,
                        Message = $"{dept.DepartmentCode} has {q.FilledSeats} filled {q.QuotaLabel} admission(s) while allocated seats are 0."
                    });
                }
                else if (q.OverFilledSeats > 0)
                {
                    deptWarnings.Add(new SeatMatrixWarningDto
                    {
                        Severity = "error",
                        Code = "QUOTA_OVERFILLED",
                        ScopeType = "DEPARTMENT",
                        DepartmentId = dept.DepartmentId,
                        QuotaCode = q.QuotaCode,
                        Message = $"{dept.DepartmentCode} {q.QuotaLabel} is overfilled by {q.OverFilledSeats} seat(s) ({q.FilledSeats}/{q.AllocatedSeats})."
                    });
                }
            }

            var deptDto = new DepartmentManagementQuotaDto
            {
                DepartmentId = dept.DepartmentId,
                DepartmentCode = dept.DepartmentCode,
                DepartmentName = dept.DepartmentName,
                BranchCount = branchCount,
                BranchesWithIntakeCount = branchesWithIntakeCount,
                MissingIntakeBranchCount = missingCount,
                MissingIntakeBranches = missingBranches,
                IntakeStatus = intakeStatus,
                TotalIntake = confirmedTotalIntake,
                ManagementQuotaPercentage = mgmtQuota?.IsConfigured == true ? mgmtQuota.QuotaPercentage : null,
                ConfiguredQuotaTotalPercentage = deptConfiguredPctSum,
                ConfigurationScopeType = configScopeType,
                IsQuotaConfigured = isAnyQuotaConfigured,
                IsIntakeConfigured = intakeStatus == "COMPLETE",
                IsIntakeComplete = intakeStatus == "COMPLETE",
                IsIntakePartiallyConfigured = intakeStatus == "PARTIAL",
                TotalManagementSeats = mgmtAllocated,
                FilledManagementSeats = mgmtFilled,
                AvailableManagementSeats = mgmtAvail,
                FilledPercentage = mgmtFilledPct,
                RemainingPercentage = mgmtRemPct,
                OverFilledSeats = mgmtOver,
                TotalAllocatedSeats = totalAllocated,
                TotalAvailableSeats = totalAvailQuota,
                TotalOverFilledSeats = totalOverQuota,
                TotalApprovedEnrolledStudents = totalFilledQuota,
                UnspecifiedQuotaStudents = unspecifiedCount,
                Quotas = deptQuotas,
                Branches = branchDtos,
                Warnings = deptWarnings
            };

            deptDtos.Add(deptDto);
            collegeWarnings.AddRange(deptWarnings);
        }

        var summary = BuildSummary(deptDtos, catalogByCode, collegeWarnings);

        return new ManagementQuotaDashboardDto
        {
            CollegeId = collegeId,
            AcademicYearId = requestedAcademicYearId,
            AcademicYearName = academicYearName,
            SeatRoundingMethod = RoundingMethodFloor,
            SeatRoundingDescription = RoundingDescription,
            QuotaCatalog = catalogByCode.Values
                .OrderBy(x => x.DisplayOrder)
                .ThenBy(x => x.QuotaLabel, StringComparer.OrdinalIgnoreCase)
                .ToList(),
            Summary = summary,
            Departments = deptDtos,
            Warnings = collegeWarnings
        };
    }

    private static BranchQuotaMatrixDto BuildBranchDto(
        BranchSourceRow branch,
        long targetYearId,
        List<QuotaConfigSourceRow> deptConfigs,
        List<AdmissionQuotaCountRow> branchAdmissions,
        Dictionary<string, QuotaCategoryDefinitionDto> catalogByCode,
        Dictionary<string, QuotaCategoryDefinitionDto> customLookup)
    {
        var (resolvedScope, activeConfigs) = ResolveConfigScope(deptConfigs, branch.CourseId, branch.BranchId, targetYearId);
        var branchWarnings = new List<SeatMatrixWarningDto>();

        if (!branch.IntakeCapacity.HasValue)
        {
            branchWarnings.Add(new SeatMatrixWarningDto
            {
                Severity = "warning",
                Code = "MISSING_BRANCH_INTAKE",
                ScopeType = "BRANCH",
                DepartmentId = branch.DepartmentId,
                CourseId = branch.CourseId,
                BranchId = branch.BranchId,
                Message = $"Branch {branch.BranchCode} ({branch.CourseCode}) has NULL intake_capacity."
            });
        }

        var quotaMap = new Dictionary<string, QuotaCategoryAllocationDto>(StringComparer.OrdinalIgnoreCase);

        foreach (var cfg in activeConfigs)
        {
            var (code, label, order, isStd) = NormalizeQuotaCategory(cfg.QuotaCode, cfg.QuotaLabel, cfg.DisplayOrder);
            var pct = decimal.Round(cfg.QuotaPercentage, 2, MidpointRounding.AwayFromZero);
            var allocated = branch.IntakeCapacity.HasValue ? AllocateSeatsFloor(branch.IntakeCapacity.Value, pct) : 0;

            quotaMap[code] = new QuotaCategoryAllocationDto
            {
                QuotaCode = code,
                QuotaLabel = label,
                DisplayOrder = order,
                IsStandard = isStd,
                IsUnspecified = false,
                QuotaPercentage = pct,
                IsConfigured = true,
                ConfiguredScopeCount = 1,
                AllocatedSeats = allocated
            };
        }

        foreach (var adm in branchAdmissions)
        {
            var (code, label, order, isStd, isUnspecified) = MapAdmissionQuota(adm.AdmissionQuota, customLookup);
            if (!isUnspecified && !catalogByCode.ContainsKey(code))
            {
                var def = new QuotaCategoryDefinitionDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStd
                };
                catalogByCode[code] = def;
                customLookup[code] = def;
                customLookup[label] = def;
            }

            if (!quotaMap.TryGetValue(code, out var q))
            {
                q = new QuotaCategoryAllocationDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStd,
                    IsUnspecified = isUnspecified,
                    QuotaPercentage = null,
                    IsConfigured = false,
                    ConfiguredScopeCount = 0,
                    AllocatedSeats = 0
                };
                quotaMap[code] = q;
            }

            q.FilledSeats += adm.StudentCount;
        }

        foreach (var q in quotaMap.Values)
        {
            var (avail, over, filledPct, remPct) = ComputeSeatMetrics(q.AllocatedSeats, q.FilledSeats);
            q.AvailableSeats = avail;
            q.OverFilledSeats = over;
            q.FilledPercentage = filledPct;
            q.RemainingPercentage = remPct;

            if (q.IsUnspecified && q.FilledSeats > 0)
            {
                branchWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "UNSPECIFIED_ADMISSION_QUOTA",
                    ScopeType = "BRANCH",
                    DepartmentId = branch.DepartmentId,
                    CourseId = branch.CourseId,
                    BranchId = branch.BranchId,
                    QuotaCode = q.QuotaCode,
                    Message = $"{branch.BranchCode} ({branch.CourseCode}) has {q.FilledSeats} approved admission(s) without AdmissionQuota."
                });
            }
            else if (q.FilledSeats > 0 && q.AllocatedSeats == 0)
            {
                branchWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "warning",
                    Code = "FILLED_WITHOUT_ALLOCATION",
                    ScopeType = "BRANCH",
                    DepartmentId = branch.DepartmentId,
                    CourseId = branch.CourseId,
                    BranchId = branch.BranchId,
                    QuotaCode = q.QuotaCode,
                    Message = $"{branch.BranchCode} ({branch.CourseCode}) has {q.FilledSeats} filled {q.QuotaLabel} seat(s) with 0 allocated."
                });
            }
            else if (q.OverFilledSeats > 0)
            {
                branchWarnings.Add(new SeatMatrixWarningDto
                {
                    Severity = "error",
                    Code = "QUOTA_OVERFILLED",
                    ScopeType = "BRANCH",
                    DepartmentId = branch.DepartmentId,
                    CourseId = branch.CourseId,
                    BranchId = branch.BranchId,
                    QuotaCode = q.QuotaCode,
                    Message = $"{branch.BranchCode} ({branch.CourseCode}) {q.QuotaLabel} overfilled by {q.OverFilledSeats} seat(s)."
                });
            }
        }

        var quotas = quotaMap.Values
            .OrderBy(q => q.DisplayOrder)
            .ThenBy(q => q.QuotaLabel, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var mgmtQuota = quotas.FirstOrDefault(q => q.QuotaCode.Equals(ManagementCode, StringComparison.OrdinalIgnoreCase));
        var mgmtPct = mgmtQuota?.IsConfigured == true ? mgmtQuota.QuotaPercentage : null;
        var mgmtAllocated = mgmtPct.HasValue && branch.IntakeCapacity.HasValue
            ? AllocateSeatsFloor(branch.IntakeCapacity.Value, mgmtPct.Value)
            : 0;
        var mgmtFilled = mgmtQuota?.FilledSeats ?? 0;
        var (mgmtAvail, mgmtOver, mgmtFilledPct, mgmtRemPct) = ComputeSeatMetrics(mgmtAllocated, mgmtFilled);

        var isQuotaConfigured = activeConfigs.Count > 0;
        var configuredTotalPct = isQuotaConfigured
            ? decimal.Round(activeConfigs.Sum(c => c.QuotaPercentage), 2, MidpointRounding.AwayFromZero)
            : (decimal?)null;

        if (configuredTotalPct is > 100.00m)
        {
            branchWarnings.Add(new SeatMatrixWarningDto
            {
                Severity = "error",
                Code = "INVALID_QUOTA_TOTAL",
                ScopeType = "BRANCH",
                DepartmentId = branch.DepartmentId,
                CourseId = branch.CourseId,
                BranchId = branch.BranchId,
                Message = $"{branch.BranchCode} ({branch.CourseCode}) active quota percentages sum to {configuredTotalPct:0.##}% (> 100%)."
            });
        }

        return new BranchQuotaMatrixDto
        {
            BranchId = branch.BranchId,
            DepartmentId = branch.DepartmentId,
            CourseId = branch.CourseId,
            BranchCode = branch.BranchCode,
            BranchName = branch.BranchName,
            ShortName = branch.ShortName,
            CourseCode = branch.CourseCode,
            CourseName = branch.CourseName,
            CourseType = branch.CourseType,
            IntakeCapacity = branch.IntakeCapacity,
            IsIntakeConfigured = branch.IntakeCapacity.HasValue,
            IntakeStatus = branch.IntakeCapacity.HasValue ? "CONFIGURED" : "MISSING",
            ResolvedConfigScope = resolvedScope,
            IsQuotaConfigured = isQuotaConfigured,
            ConfiguredQuotaTotalPercentage = configuredTotalPct,
            ManagementQuotaPercentage = mgmtPct,
            TotalManagementSeats = mgmtAllocated,
            FilledManagementSeats = mgmtFilled,
            AvailableManagementSeats = mgmtAvail,
            FilledPercentage = mgmtFilledPct,
            RemainingPercentage = mgmtRemPct,
            OverFilledSeats = mgmtOver,
            TotalAllocatedSeats = quotas.Sum(q => q.AllocatedSeats),
            TotalFilledSeats = quotas.Sum(q => q.FilledSeats),
            TotalAvailableSeats = quotas.Sum(q => q.AvailableSeats),
            TotalOverFilledSeats = quotas.Sum(q => q.OverFilledSeats),
            TotalApprovedEnrolledStudents = quotas.Sum(q => q.FilledSeats),
            UnspecifiedQuotaStudents = quotas.FirstOrDefault(q => q.IsUnspecified)?.FilledSeats ?? 0,
            Quotas = quotas,
            Warnings = branchWarnings
        };
    }

    private static (string ScopeLabel, List<QuotaConfigSourceRow> Entries) ResolveConfigScope(
        List<QuotaConfigSourceRow> deptConfigs,
        long courseId,
        long branchId,
        long targetYearId)
    {
        if (deptConfigs.Count == 0)
            return ("UNCONFIGURED", new List<QuotaConfigSourceRow>());

        var candidates = new List<(string Label, Func<QuotaConfigSourceRow, bool> Predicate)>();
        if (branchId > 0)
        {
            if (targetYearId > 0)
                candidates.Add(("BRANCH_YEAR", c => c.BranchId == branchId && (c.CourseId == 0 || c.CourseId == courseId) && c.AcademicYearId == targetYearId));
            candidates.Add(("BRANCH_ALL_YEARS", c => c.BranchId == branchId && (c.CourseId == 0 || c.CourseId == courseId) && c.AcademicYearId == 0));
        }

        if (courseId > 0)
        {
            if (targetYearId > 0)
                candidates.Add(("COURSE_YEAR", c => c.BranchId == 0 && c.CourseId == courseId && c.AcademicYearId == targetYearId));
            candidates.Add(("COURSE_ALL_YEARS", c => c.BranchId == 0 && c.CourseId == courseId && c.AcademicYearId == 0));
        }

        // Department-level configs apply only when no branch/course scope is targeted (branchless departments),
        // never cascading to individual branches under the same department.
        if (branchId == 0 && courseId == 0)
        {
            if (targetYearId > 0)
                candidates.Add(("DEPARTMENT_YEAR", c => c.BranchId == 0 && c.CourseId == 0 && c.AcademicYearId == targetYearId));
            candidates.Add(("DEPARTMENT_ALL_YEARS", c => c.BranchId == 0 && c.CourseId == 0 && c.AcademicYearId == 0));
        }

        foreach (var (label, predicate) in candidates)
        {
            var matched = deptConfigs.Where(predicate).ToList();
            if (matched.Count > 0)
                return (label, matched);
        }

        return ("UNCONFIGURED", new List<QuotaConfigSourceRow>());
    }

    private static string ClassifyDepartmentConfigScope(List<BranchQuotaMatrixDto> branchDtos)
    {
        var configured = branchDtos.Where(b => b.IsQuotaConfigured).ToList();
        if (configured.Count == 0)
            return "UNCONFIGURED";

        var distinctKinds = configured
            .Select(b => b.ResolvedConfigScope.StartsWith("BRANCH", StringComparison.Ordinal)
                ? "BRANCH"
                : b.ResolvedConfigScope.StartsWith("COURSE", StringComparison.Ordinal)
                    ? "COURSE"
                    : "DEPARTMENT")
            .Distinct(StringComparer.Ordinal)
            .ToList();

        return distinctKinds.Count == 1 ? distinctKinds[0] : "MIXED";
    }

    private static decimal? ComputeDepartmentConfiguredPercentageSum(
        List<BranchQuotaMatrixDto> branchDtos,
        List<QuotaConfigSourceRow> deptFallbackConfigs)
    {
        if (branchDtos.Count == 0)
        {
            return deptFallbackConfigs.Count > 0
                ? decimal.Round(deptFallbackConfigs.Sum(x => x.QuotaPercentage), 2, MidpointRounding.AwayFromZero)
                : null;
        }

        var configuredBranches = branchDtos.Where(b => b.IsQuotaConfigured).ToList();
        if (configuredBranches.Count == 0)
            return null;

        var intakeWeighted = configuredBranches.Where(b => (b.IntakeCapacity ?? 0) > 0).ToList();
        if (intakeWeighted.Count > 0)
        {
            var numerator = intakeWeighted.Sum(b => b.IntakeCapacity!.Value * (b.ConfiguredQuotaTotalPercentage ?? 0m));
            var denominator = intakeWeighted.Sum(b => b.IntakeCapacity!.Value);
            return decimal.Round(numerator / denominator, 2, MidpointRounding.AwayFromZero);
        }

        return decimal.Round(configuredBranches.Average(b => b.ConfiguredQuotaTotalPercentage ?? 0m), 2, MidpointRounding.AwayFromZero);
    }

    private static Dictionary<string, QuotaCategoryAllocationDto> AggregateDepartmentQuotas(
        List<BranchQuotaMatrixDto> branchDtos,
        List<AdmissionQuotaCountRow> orphanAdmissions,
        List<QuotaConfigSourceRow> deptFallbackConfigs,
        Dictionary<string, QuotaCategoryDefinitionDto> catalogByCode,
        Dictionary<string, QuotaCategoryDefinitionDto> customLookup)
    {
        var map = new Dictionary<string, QuotaCategoryAllocationDto>(StringComparer.OrdinalIgnoreCase);

        if (branchDtos.Count == 0)
        {
            foreach (var cfg in deptFallbackConfigs)
            {
                var (code, label, order, isStd) = NormalizeQuotaCategory(cfg.QuotaCode, cfg.QuotaLabel, cfg.DisplayOrder);
                var pct = decimal.Round(cfg.QuotaPercentage, 2, MidpointRounding.AwayFromZero);
                map[code] = new QuotaCategoryAllocationDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStd,
                    IsUnspecified = false,
                    QuotaPercentage = pct,
                    IsConfigured = true,
                    ConfiguredScopeCount = 1,
                    AllocatedSeats = 0
                };
            }
        }
        else
        {
            var weightedPctSums = new Dictionary<string, (decimal WeightedSum, int IntakeWeight, List<decimal> RawPcts)>(StringComparer.OrdinalIgnoreCase);

            foreach (var branch in branchDtos)
            {
                foreach (var bq in branch.Quotas)
                {
                    if (!map.TryGetValue(bq.QuotaCode, out var agg))
                    {
                        agg = new QuotaCategoryAllocationDto
                        {
                            QuotaCode = bq.QuotaCode,
                            QuotaLabel = bq.QuotaLabel,
                            DisplayOrder = bq.DisplayOrder,
                            IsStandard = bq.IsStandard,
                            IsUnspecified = bq.IsUnspecified,
                        };
                        map[bq.QuotaCode] = agg;
                    }

                    agg.AllocatedSeats += bq.AllocatedSeats;
                    agg.FilledSeats += bq.FilledSeats;

                    if (bq.IsConfigured && bq.QuotaPercentage.HasValue)
                    {
                        agg.IsConfigured = true;
                        agg.ConfiguredScopeCount += 1;

                        if (!weightedPctSums.TryGetValue(bq.QuotaCode, out var acc))
                            acc = (0m, 0, new List<decimal>());

                        acc.RawPcts.Add(bq.QuotaPercentage.Value);
                        if ((branch.IntakeCapacity ?? 0) > 0)
                        {
                            acc.WeightedSum += branch.IntakeCapacity!.Value * bq.QuotaPercentage.Value;
                            acc.IntakeWeight += branch.IntakeCapacity!.Value;
                        }
                        weightedPctSums[bq.QuotaCode] = acc;
                    }
                }
            }

            // Compute department-level QuotaPercentage ONLY across branches where that quota is configured
            // (never treating unconfigured branches as 0%).
            foreach (var (code, acc) in weightedPctSums)
            {
                if (!map.TryGetValue(code, out var agg)) continue;
                agg.QuotaPercentage = acc.IntakeWeight > 0
                    ? decimal.Round(acc.WeightedSum / acc.IntakeWeight, 2, MidpointRounding.AwayFromZero)
                    : decimal.Round(acc.RawPcts.Average(), 2, MidpointRounding.AwayFromZero);
            }
        }

        foreach (var adm in orphanAdmissions)
        {
            var (code, label, order, isStd, isUnspecified) = MapAdmissionQuota(adm.AdmissionQuota, customLookup);
            if (!isUnspecified && !catalogByCode.ContainsKey(code))
            {
                var def = new QuotaCategoryDefinitionDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStd
                };
                catalogByCode[code] = def;
                customLookup[code] = def;
                customLookup[label] = def;
            }

            if (!map.TryGetValue(code, out var agg))
            {
                agg = new QuotaCategoryAllocationDto
                {
                    QuotaCode = code,
                    QuotaLabel = label,
                    DisplayOrder = order,
                    IsStandard = isStd,
                    IsUnspecified = isUnspecified
                };
                map[code] = agg;
            }

            agg.FilledSeats += adm.StudentCount;
        }

        foreach (var q in map.Values)
        {
            var (avail, over, filledPct, remPct) = ComputeSeatMetrics(q.AllocatedSeats, q.FilledSeats);
            q.AvailableSeats = avail;
            q.OverFilledSeats = over;
            q.FilledPercentage = filledPct;
            q.RemainingPercentage = remPct;
        }

        return map;
    }

    private static ManagementQuotaSummaryDto BuildSummary(
        List<DepartmentManagementQuotaDto> deptDtos,
        Dictionary<string, QuotaCategoryDefinitionDto> catalogByCode,
        List<SeatMatrixWarningDto> warnings)
    {
        var allBranches = deptDtos.SelectMany(d => d.Branches).ToList();
        var completeDepts = deptDtos.Count(d => d.IntakeStatus == "COMPLETE");
        var partialDepts = deptDtos.Count(d => d.IntakeStatus == "PARTIAL");
        var missingDepts = deptDtos.Count(d => d.IntakeStatus == "NOT_CONFIGURED");
        var noBranchDepts = deptDtos.Count(d => d.IntakeStatus == "NO_BRANCHES");

        var quotaSummaryMap = new Dictionary<string, QuotaCategoryAllocationDto>(StringComparer.OrdinalIgnoreCase);
        var pctAccumulator = new Dictionary<string, (decimal WeightedSum, int IntakeWeight, List<decimal> RawPcts)>(StringComparer.OrdinalIgnoreCase);

        // Weight summary quota percentages strictly across configured branches with positive intake
        // (and fallback to configured departments without branches if applicable), never diluting by unconfigured units.
        foreach (var dept in deptDtos)
        {
            if (dept.Branches.Count > 0)
            {
                foreach (var branch in dept.Branches)
                {
                    foreach (var q in branch.Quotas)
                    {
                        AccumulateSummaryQuota(quotaSummaryMap, pctAccumulator, q, branch.IntakeCapacity);
                    }
                }
            }
            else
            {
                foreach (var q in dept.Quotas)
                {
                    AccumulateSummaryQuota(quotaSummaryMap, pctAccumulator, q, null);
                }
            }
        }

        // Also include any orphan quota rows present on dept.Quotas if not already captured by branches
        foreach (var dept in deptDtos.Where(d => d.Branches.Count > 0))
        {
            foreach (var dq in dept.Quotas)
            {
                var branchFilled = dept.Branches.SelectMany(b => b.Quotas).Where(bq => bq.QuotaCode.Equals(dq.QuotaCode, StringComparison.OrdinalIgnoreCase)).Sum(bq => bq.FilledSeats);
                var orphanDelta = dq.FilledSeats - branchFilled;
                if (orphanDelta > 0)
                {
                    if (!quotaSummaryMap.TryGetValue(dq.QuotaCode, out var sq))
                    {
                        sq = new QuotaCategoryAllocationDto
                        {
                            QuotaCode = dq.QuotaCode,
                            QuotaLabel = dq.QuotaLabel,
                            DisplayOrder = dq.DisplayOrder,
                            IsStandard = dq.IsStandard,
                            IsUnspecified = dq.IsUnspecified
                        };
                        quotaSummaryMap[dq.QuotaCode] = sq;
                    }
                    sq.FilledSeats += orphanDelta;
                }
            }
        }

        foreach (var (code, acc) in pctAccumulator)
        {
            if (!quotaSummaryMap.TryGetValue(code, out var sq)) continue;
            sq.QuotaPercentage = acc.IntakeWeight > 0
                ? decimal.Round(acc.WeightedSum / acc.IntakeWeight, 2, MidpointRounding.AwayFromZero)
                : decimal.Round(acc.RawPcts.Average(), 2, MidpointRounding.AwayFromZero);
        }

        foreach (var sq in quotaSummaryMap.Values)
        {
            var (avail, over, filledPct, remPct) = ComputeSeatMetrics(sq.AllocatedSeats, sq.FilledSeats);
            sq.AvailableSeats = avail;
            sq.OverFilledSeats = over;
            sq.FilledPercentage = filledPct;
            sq.RemainingPercentage = remPct;
        }

        var quotaTotals = quotaSummaryMap.Values
            .OrderBy(q => q.DisplayOrder)
            .ThenBy(q => q.QuotaLabel, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var totalIntake = deptDtos.Sum(d => d.TotalIntake);
        var mgmtTotal = quotaTotals.FirstOrDefault(q => q.QuotaCode.Equals(ManagementCode, StringComparison.OrdinalIgnoreCase));
        var mgmtAllocated = mgmtTotal?.AllocatedSeats ?? 0;
        var mgmtFilled = mgmtTotal?.FilledSeats ?? 0;
        var (mgmtAvail, mgmtOver, mgmtFilledPct, mgmtRemPct) = ComputeSeatMetrics(mgmtAllocated, mgmtFilled);

        var totalAllocated = quotaTotals.Sum(q => q.AllocatedSeats);
        var totalFilled = quotaTotals.Sum(q => q.FilledSeats);
        var totalAvail = quotaTotals.Sum(q => q.AvailableSeats);
        var totalOver = quotaTotals.Sum(q => q.OverFilledSeats);
        var unspecifiedTotal = quotaTotals.FirstOrDefault(q => q.IsUnspecified)?.FilledSeats ?? 0;
        var (_, _, overallFilledPct, overallRemPct) = ComputeSeatMetrics(totalAllocated, totalFilled);

        // Compute OverallAllocatedPercentage only across branches/departments that actually have quota config + intake.
        var configuredIntakeTotal = allBranches
            .Where(b => b.IsQuotaConfigured && (b.IntakeCapacity ?? 0) > 0)
            .Sum(b => b.IntakeCapacity!.Value);
        decimal? overallAllocatedPct = configuredIntakeTotal > 0
            ? decimal.Round(
                allBranches
                    .Where(b => b.IsQuotaConfigured && (b.IntakeCapacity ?? 0) > 0)
                    .Sum(b => b.IntakeCapacity!.Value * (b.ConfiguredQuotaTotalPercentage ?? 0m)) / configuredIntakeTotal,
                2,
                MidpointRounding.AwayFromZero)
            : null;

        return new ManagementQuotaSummaryDto
        {
            TotalDepartments = deptDtos.Count,
            ConfiguredDepartments = deptDtos.Count(d => d.IsQuotaConfigured),
            CompleteIntakeDepartments = completeDepts,
            PartialIntakeDepartments = partialDepts,
            MissingIntakeDepartments = missingDepts,
            NoBranchDepartments = noBranchDepts,
            IncompleteIntakeDepartments = deptDtos.Count - completeDepts,
            TotalBranches = allBranches.Count,
            BranchesWithIntakeCount = allBranches.Count(b => b.IsIntakeConfigured),
            MissingIntakeBranchCount = allBranches.Count(b => !b.IsIntakeConfigured),
            IsIntakeComplete = deptDtos.Count > 0 && completeDepts == deptDtos.Count,
            TotalIntake = totalIntake,
            ManagementQuotaPercentage = mgmtTotal?.IsConfigured == true ? mgmtTotal.QuotaPercentage : null,
            TotalManagementSeats = mgmtAllocated,
            FilledManagementSeats = mgmtFilled,
            AvailableManagementSeats = mgmtAvail,
            FilledPercentage = mgmtFilledPct,
            RemainingPercentage = mgmtRemPct,
            OverFilledSeats = mgmtOver,
            TotalAllocatedSeats = totalAllocated,
            TotalFilledQuotaSeats = totalFilled,
            TotalAvailableQuotaSeats = totalAvail,
            TotalOverFilledQuotaSeats = totalOver,
            TotalApprovedEnrolledStudents = totalFilled,
            UnspecifiedQuotaStudents = unspecifiedTotal,
            OverallAllocatedPercentage = overallAllocatedPct,
            OverallFilledPercentage = overallFilledPct,
            OverallRemainingPercentage = overallRemPct,
            HasPartialIntake = partialDepts > 0 || missingDepts > 0,
            HasUnconfiguredQuota = deptDtos.Any(d => !d.IsQuotaConfigured),
            HasOverfilledQuota = totalOver > 0,
            HasUnspecifiedAdmissions = unspecifiedTotal > 0,
            QuotaTotals = quotaTotals,
            Warnings = warnings
        };
    }

    private static void AccumulateSummaryQuota(
        Dictionary<string, QuotaCategoryAllocationDto> quotaSummaryMap,
        Dictionary<string, (decimal WeightedSum, int IntakeWeight, List<decimal> RawPcts)> pctAccumulator,
        QuotaCategoryAllocationDto q,
        int? branchIntake)
    {
        if (!quotaSummaryMap.TryGetValue(q.QuotaCode, out var sq))
        {
            sq = new QuotaCategoryAllocationDto
            {
                QuotaCode = q.QuotaCode,
                QuotaLabel = q.QuotaLabel,
                DisplayOrder = q.DisplayOrder,
                IsStandard = q.IsStandard,
                IsUnspecified = q.IsUnspecified
            };
            quotaSummaryMap[q.QuotaCode] = sq;
        }

        sq.AllocatedSeats += q.AllocatedSeats;
        sq.FilledSeats += q.FilledSeats;

        if (q.IsConfigured && q.QuotaPercentage.HasValue)
        {
            sq.IsConfigured = true;
            sq.ConfiguredScopeCount += 1;

            if (!pctAccumulator.TryGetValue(q.QuotaCode, out var acc))
                acc = (0m, 0, new List<decimal>());

            acc.RawPcts.Add(q.QuotaPercentage.Value);
            if (branchIntake is > 0)
            {
                acc.WeightedSum += branchIntake.Value * q.QuotaPercentage.Value;
                acc.IntakeWeight += branchIntake.Value;
            }
            pctAccumulator[q.QuotaCode] = acc;
        }
    }

    public sealed record ValidatedQuotaEntry(
        string QuotaCode,
        string QuotaLabel,
        decimal QuotaPercentage,
        int DisplayOrder,
        bool IsActive);

    public sealed class DepartmentSourceRow
    {
        public long DepartmentId { get; set; }
        public string DepartmentCode { get; set; } = "";
        public string DepartmentName { get; set; } = "";
    }

    public sealed class BranchSourceRow
    {
        public long BranchId { get; set; }
        public long DepartmentId { get; set; }
        public long CourseId { get; set; }
        public string BranchCode { get; set; } = "";
        public string BranchName { get; set; } = "";
        public string? ShortName { get; set; }
        public int? IntakeCapacity { get; set; }
        public string CourseCode { get; set; } = "";
        public string CourseName { get; set; } = "";
        public string? CourseType { get; set; }
    }

    public sealed class QuotaConfigSourceRow
    {
        public long DepartmentId { get; set; }
        public long CourseId { get; set; }
        public long BranchId { get; set; }
        public long AcademicYearId { get; set; }
        public string QuotaCode { get; set; } = "";
        public string QuotaLabel { get; set; } = "";
        public decimal QuotaPercentage { get; set; }
        public int DisplayOrder { get; set; }
        public bool IsActive { get; set; } = true;
    }

    public sealed class AdmissionQuotaCountRow
    {
        public long DepartmentId { get; set; }
        public long? CourseId { get; set; }
        public long? BranchId { get; set; }
        public string? AdmissionQuota { get; set; }
        public int StudentCount { get; set; }
    }
}
