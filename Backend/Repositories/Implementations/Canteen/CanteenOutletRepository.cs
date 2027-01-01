using System.Data;
using CollegeManagement.API.Data;
using BTech.MultiTenancy;
using CollegeManagement.API.DTOs.Canteen.Outlets;
using CollegeManagement.API.Models.Canteen;
using CollegeManagement.API.Repositories.Interfaces.Canteen;
using Dapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.AspNetCore.Http;

namespace CollegeManagement.API.Repositories.Implementations.Canteen
{
    public class CanteenOutletRepository : ICanteenOutletRepository
    {
        private readonly AppDbContext _context;
        private readonly ITenantConnectionFactory _dbConnectionFactory;
        private readonly ITenantContext _tenantContext;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public CanteenOutletRepository(AppDbContext context, ITenantConnectionFactory dbConnectionFactory, ITenantContext tenantContext, IHttpContextAccessor httpContextAccessor)
        {
            _context = context;
            _dbConnectionFactory = dbConnectionFactory;
            _tenantContext = tenantContext;
            _httpContextAccessor = httpContextAccessor;
        }

        private int CurrentCollegeId()
        {
            var claim = _httpContextAccessor.HttpContext?.User.FindFirst("collegeId")?.Value
                ?? _httpContextAccessor.HttpContext?.User.FindFirst("CollegeId")?.Value;
            if (int.TryParse(claim, out var claimId) && claimId > 0) return claimId;
            if (_tenantContext.CollegeId is > 0) return checked((int)_tenantContext.CollegeId.Value);
            throw new InvalidOperationException("Authenticated college scope is missing.");
        }

        private sealed class CanteenOutletAssignedStaffRow
        {
            public int OutletId { get; set; }
            public string? Role { get; set; }
            public string? FullName { get; set; }
            public string? Email { get; set; }
            public string? PhoneNumber { get; set; }
        }

        private sealed class BTechCanteenStaffRow
        {
            public long UserId { get; set; }
            public string? EmployeeId { get; set; }
            public string? FullName { get; set; }
            public string? RoleName { get; set; }
            public string? Designation { get; set; }
        }

        public async Task<IEnumerable<CanteenOutlet>> GetAllAsync(int campusId, string? status = null, string? search = null)
        {
            var sql = @"SELECT OutletId, CollegeId, CampusId, Code, Name, Location,
                               OpenTime, CloseTime, FssaiLicenseNo, FssaiValidTill,
                               ContactNumber, Status, IsOrderAcceptanceEnabled,
                               WorkingDays, AdminContactJson, CreatedAt, UpdatedAt
                        FROM CanteenOutlets
                        WHERE CollegeId = @CollegeId
                          AND (@CampusId <= 0 OR CampusId = @CampusId)
                          AND (@Status IS NULL OR LOWER(Status) = LOWER(@Status))
                          AND (@Search IS NULL OR LOWER(Name) LIKE CONCAT('%', LOWER(@Search), '%')
                               OR LOWER(Code) LIKE CONCAT('%', LOWER(@Search), '%')
                               OR LOWER(COALESCE(Location, '')) LIKE CONCAT('%', LOWER(@Search), '%'))
                        ORDER BY OutletId DESC";
            using var connection = _dbConnectionFactory.CreateConnection();
            var list = (await connection.QueryAsync<CanteenOutlet>(sql, new
            {
                CollegeId = CurrentCollegeId(),
                CampusId = campusId,
                Status = string.IsNullOrWhiteSpace(status) ? null : status.Trim(),
                Search = string.IsNullOrWhiteSpace(search) ? null : search.Trim()
            })).ToList();
            await EnrichOutletsFromStaffAssignmentsAsync(list);
            return list;
        }

        public async Task<CanteenOutlet?> GetByIdAsync(int outletId, int campusId)
        {
            var outlet = await _context.CanteenOutlets
                .Include(o => o.Settings)
                .FirstOrDefaultAsync(o => o.OutletId == outletId && o.CollegeId == CurrentCollegeId() && (campusId <= 0 || o.CampusId == campusId));
            if (outlet != null)
            {
                await EnrichOutletsFromStaffAssignmentsAsync(new[] { outlet });
            }
            return outlet;
        }

        private async Task EnrichOutletsFromStaffAssignmentsAsync(IEnumerable<CanteenOutlet> outlets)
        {
            var outletList = outlets.Where(o => o != null).ToList();
            if (outletList.Count == 0) return;

            var outletIds = outletList.Select(o => o.OutletId).Distinct().ToList();
            // BTech stores its users in `users`, with mobile (not PhoneNumber).
            // Restrict the lookup to the outlets being enriched and active assignments.
            using var connection = _dbConnectionFactory.CreateConnection();
            var assignments = (await connection.QueryAsync<CanteenOutletAssignedStaffRow>(@"
                SELECT a.OutletId, a.Role,
                       u.full_name AS FullName,
                       u.email AS Email,
                       u.mobile AS PhoneNumber
                FROM CanteenStaffAssignments a
                JOIN CanteenOutlets o
                  ON o.OutletId = a.OutletId
                 AND o.CampusId = a.CampusId
                JOIN users u
                  ON u.user_id = a.UserId
                 AND u.college_id = a.CollegeId
                WHERE a.OutletId IN @OutletIds
                  AND a.IsActive = 1
                  AND u.status = 1
                  AND u.deleted_at IS NULL",
                new { OutletIds = outletIds })).ToList();

            if (assignments.Count == 0) return;

            foreach (var outlet in outletList)
            {
                var outletAssignments = assignments.Where(a => a.OutletId == outlet.OutletId).ToList();
                if (outletAssignments.Count == 0) continue;

                var (chefs, cashiers) = ExtractStaffLabelsFromJson(outlet.AdminContactJson);
                if (chefs.Count > 0 || cashiers.Count > 0) continue;

                var chefAssign = outletAssignments.FirstOrDefault(a => (a.Role ?? "").ToLowerInvariant().Contains("chef"));
                var cashierAssign = outletAssignments.FirstOrDefault(a => (a.Role ?? "").ToLowerInvariant().Contains("cashier"));

                var assignedStaffPayload = new List<object>();
                string chefLabel = chefAssign != null ? $"{chefAssign.FullName} (Canteen Chef)" : string.Empty;
                string cashierLabel = cashierAssign != null ? $"{cashierAssign.FullName} (Cashier - Canteen Cashier)" : string.Empty;

                if (!string.IsNullOrEmpty(chefLabel))
                {
                    assignedStaffPayload.Add(new { id = "STF-CHEF", name = chefLabel, role = "Lead Chef", phone = chefAssign?.PhoneNumber ?? "", status = "Active" });
                }
                if (!string.IsNullOrEmpty(cashierLabel))
                {
                    assignedStaffPayload.Add(new { id = "STF-CASH", name = cashierLabel, role = "Billing Cashier", phone = cashierAssign?.PhoneNumber ?? "", status = "Active" });
                }

                Dictionary<string, object?> jsonObj;
                try
                {
                    jsonObj = !string.IsNullOrWhiteSpace(outlet.AdminContactJson)
                        ? System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object?>>(outlet.AdminContactJson) ?? new()
                        : new();
                }
                catch
                {
                    jsonObj = new();
                }

                if (!string.IsNullOrEmpty(chefLabel))
                {
                    jsonObj["assignedChef"] = chefLabel;
                    jsonObj["chef"] = chefLabel;
                }
                if (!string.IsNullOrEmpty(cashierLabel))
                {
                    jsonObj["assignedCashier"] = cashierLabel;
                    jsonObj["cashier"] = cashierLabel;
                }
                jsonObj["assignedStaff"] = assignedStaffPayload;
                outlet.AdminContactJson = System.Text.Json.JsonSerializer.Serialize(jsonObj);
            }
        }

        public async Task<CanteenOutlet?> GetByCodeAsync(string code, int campusId)
        {
            var upperCode = code.Trim().ToUpper();
            return await _context.CanteenOutlets
                .Include(o => o.Settings)
                .FirstOrDefaultAsync(o => o.CollegeId == CurrentCollegeId() && (campusId <= 0 || o.CampusId == campusId) && o.Code.ToUpper() == upperCode);
        }

        public async Task<bool> ExistsByCodeAsync(string code, int campusId, int? excludeOutletId = null)
        {
            var upperCode = code.Trim().ToUpper();
            return await _context.CanteenOutlets
                .AnyAsync(o => o.CollegeId == CurrentCollegeId() && (campusId <= 0 || o.CampusId == campusId) &&
                               o.Code.ToUpper() == upperCode &&
                               (excludeOutletId == null || o.OutletId != excludeOutletId));
        }

        public async Task<CanteenOutlet> CreateAsync(CanteenOutlet outlet)
        {
            if (_tenantContext.CollegeId is not > 0)
                throw new InvalidOperationException("Authenticated college scope is required for canteen outlet creation.");
            outlet.CollegeId = CurrentCollegeId();

            // Default outlet settings if not set
            if (outlet.Settings == null)
            {
                outlet.Settings = new CanteenOutletSetting
                {
                    AutoExpireUnpaidMinutes = 10,
                    PickupHoldMinutes = 30,
                    CancellationPolicy = "UntilAccepted",
                    AllowUpi = true,
                    AllowCards = true,
                    AllowWallet = true,
                    AllowCash = true,
                    UpdatedAt = DateTime.UtcNow
                };
            }

            _context.CanteenOutlets.Add(outlet);
            await _context.SaveChangesAsync();
            return outlet;
        }

        public async Task<bool> UpdateAsync(CanteenOutlet outlet)
        {
            _context.CanteenOutlets.Update(outlet);
            var affected = await _context.SaveChangesAsync();
            return affected > 0;
        }

        public Task<IDbContextTransaction> BeginTransactionAsync() =>
            _context.Database.BeginTransactionAsync();

        public async Task<bool> DeleteAsync(int outletId, int campusId)
        {
            var outlet = await _context.CanteenOutlets.FirstOrDefaultAsync(o => o.OutletId == outletId && o.CampusId == campusId);
            if (outlet == null) return false;

            _context.CanteenOutlets.Remove(outlet);
            var affected = await _context.SaveChangesAsync();
            return affected > 0;
        }

        /// <summary>
        /// Dual ORM demonstration: Using Dapper for high-performance aggregate stats query
        /// </summary>
        public async Task<CanteenOutletStatsDto> GetStatsAsync(int campusId)
        {
            try
            {
                using var connection = _dbConnectionFactory.CreateConnection();
                var stats = await connection.QueryFirstOrDefaultAsync<CanteenOutletStatsDto>(
                    "sp_Canteen_GetCanteenOutletStats",
                    new { p_CampusId = campusId },
                    commandType: CommandType.StoredProcedure);
                return stats ?? new CanteenOutletStatsDto();
            }
            catch
            {
                // Resilient fallback to EF Core query if direct connection has local driver constraints
                var total = await _context.CanteenOutlets.CountAsync(o => o.CampusId == campusId);
                var active = await _context.CanteenOutlets.CountAsync(o => o.CampusId == campusId && o.Status == "Active");
                return new CanteenOutletStatsDto
                {
                    TotalOutlets = total,
                    ActiveOutlets = active,
                    InactiveOutlets = total - active
                };
            }
        }

        public async Task<CanteenOutletSetting?> GetSettingsAsync(int outletId)
        {
            return await _context.CanteenOutletSettings
                .FirstOrDefaultAsync(s => s.OutletId == outletId);
        }

        public async Task<bool> UpdateSettingsAsync(CanteenOutletSetting settings)
        {
            settings.UpdatedAt = DateTime.UtcNow;
            _context.CanteenOutletSettings.Update(settings);
            var affected = await _context.SaveChangesAsync();
            return affected > 0;
        }

        // There is no standalone Inter `Staffs` entity in CMS_Btech.
        // The staff identity is the BTech users.user_id (BIGINT).
        public async Task<IEnumerable<CanteenStaffOptionDto>> GetCanteenStaffOptionsAsync(int campusId)
        {
            using var connection = _dbConnectionFactory.CreateConnection();
            var staff = (await connection.QueryAsync<BTechCanteenStaffRow>(@"
                SELECT u.user_id AS UserId,
                       u.employee_user_id AS EmployeeId,
                       u.full_name AS FullName,
                       COALESCE(ep.designation, '') AS Designation,
                       COALESCE(GROUP_CONCAT(DISTINCT r.role_name SEPARATOR ', '), '') AS RoleName
                FROM users u
                LEFT JOIN employee_profiles ep
                  ON ep.user_id = u.user_id
                 AND ep.status = 1 AND ep.deleted_at IS NULL
                LEFT JOIN user_roles ur
                  ON ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
                LEFT JOIN roles r
                  ON r.role_id = ur.role_id
                 AND r.status = 1 AND r.deleted_at IS NULL
                WHERE u.status = 1 AND u.deleted_at IS NULL
                  AND (
                    @CampusId <= 0 OR EXISTS (
                      SELECT 1 FROM campuses c
                      WHERE c.campus_id = @CampusId
                        AND c.college_id = u.college_id
                        AND (
                          NOT EXISTS (
                            SELECT 1 FROM campus_user_access access_all
                            WHERE access_all.user_id = u.user_id
                              AND access_all.college_id = u.college_id
                              AND access_all.revoked_at IS NULL
                          ) OR EXISTS (
                            SELECT 1 FROM campus_user_access access_current
                            WHERE access_current.user_id = u.user_id
                              AND access_current.college_id = u.college_id
                              AND access_current.campus_id = @CampusId
                              AND access_current.revoked_at IS NULL
                          )
                        )
                    )
                  )
                  AND (
                    LOWER(COALESCE(ep.designation, '')) REGEXP 'canteen|cashier|chef|cook|kitchen'
                    OR EXISTS (
                       SELECT 1 FROM user_roles ur2
                       JOIN roles r2 ON r2.role_id = ur2.role_id
                       WHERE ur2.user_id = u.user_id
                         AND ur2.status = 1 AND ur2.removed_at IS NULL
                         AND r2.status = 1 AND r2.deleted_at IS NULL
                         AND LOWER(CONCAT(r2.role_name, ' ', r2.role_code))
                             REGEXP 'canteen|cashier|chef|cook|kitchen'
                    )
                  )
                GROUP BY u.user_id, u.employee_user_id, u.full_name, ep.designation
                ORDER BY u.full_name",
                new { CampusId = campusId })).ToList();

            static bool IsCanteenKeyword(string? value)
            {
                var text = value?.ToLowerInvariant() ?? string.Empty;
                return text.Contains("canteen") || text.Contains("cashier") ||
                       text.Contains("chef") || text.Contains("cook") || text.Contains("kitchen");
            }

            var result = new List<CanteenStaffOptionDto>();
            foreach (var person in staff)
            {
                var designation = person.Designation ?? string.Empty;
                var roleName = person.RoleName ?? string.Empty;
                var combined = $"{designation} {roleName}".ToLowerInvariant();
                var category = combined.Contains("cashier") ? "Cashier" :
                    (combined.Contains("chef") || combined.Contains("cook") || combined.Contains("kitchen")) ? "Chef" :
                    (combined.Contains("canteen staff") || combined.Contains("serving") || combined.Contains("pickup"))
                        ? "CanteenStaff"
                        : "CanteenAdmin";
                if (!IsCanteenKeyword(designation) && !IsCanteenKeyword(roleName)) continue;
                var roleDisplay = !string.IsNullOrWhiteSpace(designation) &&
                    !string.Equals(designation, roleName, StringComparison.OrdinalIgnoreCase)
                    ? (string.IsNullOrWhiteSpace(roleName) ? designation : $"{roleName} - {designation}")
                    : (string.IsNullOrWhiteSpace(roleName) ? designation : roleName);
                var name = person.FullName ?? string.Empty;
                result.Add(new CanteenStaffOptionDto
                {
                    StaffId = person.UserId,
                    UserId = person.UserId,
                    EmployeeId = person.EmployeeId ?? string.Empty,
                    FullName = name,
                    RoleName = roleName,
                    Designation = designation,
                    StaffCategory = category,
                    DisplayLabel = string.IsNullOrWhiteSpace(roleDisplay) ? name : $"{name} ({roleDisplay})"
                });
            }
            return result;
        }

        public async Task<string?> ValidateChefAssignmentAsync(int campusId, string? adminContactJson, int? excludeOutletId = null)
        {
            var (chefLabels, cashierLabels) = ExtractStaffLabelsFromJson(adminContactJson);
            if (chefLabels.Count == 0 && cashierLabels.Count == 0) return null;

            var staffOptions = (await GetCanteenStaffOptionsAsync(campusId)).ToList();
            var otherOutlets = await _context.CanteenOutlets
                .AsNoTracking()
                .Where(o => (campusId <= 0 ? o.CampusId == null : o.CampusId == campusId)
                         && o.Code != "WH-01"
                         && (!excludeOutletId.HasValue || o.OutletId != excludeOutletId.Value))
                .ToListAsync();

            var activeDbAssignments = await (
                from a in _context.CanteenStaffAssignments.AsNoTracking()
                join o in _context.CanteenOutlets.AsNoTracking() on a.OutletId equals o.OutletId
                where (campusId <= 0 ? a.CampusId == null : a.CampusId == campusId)
                   && a.IsActive
                   && o.Code != "WH-01"
                   && (!excludeOutletId.HasValue || a.OutletId != excludeOutletId.Value)
                   && a.Role != null
                select new { a.UserId, a.Role, o.OutletId, o.Name }
            ).ToListAsync();

            foreach (var rawChef in chefLabels)
            {
                var chefKey = NormalizeStaffNameKey(rawChef);
                if (string.IsNullOrEmpty(chefKey)) continue;

                var matchedOption = FindMatchingStaffOption(staffOptions, rawChef);
                if (matchedOption?.UserId > 0)
                {
                    var dbConflict = activeDbAssignments.FirstOrDefault(a =>
                        a.UserId == matchedOption.UserId.Value &&
                        (a.Role.ToLower().Contains("chef") || a.Role.ToLower().Contains("cook") || a.Role.ToLower().Contains("kitchen")));
                    if (dbConflict != null)
                    {
                        return $"Chef '{matchedOption.FullName}' is already assigned to outlet '{dbConflict.Name}'. One chef cannot be assigned to two outlets.";
                    }
                }

                foreach (var other in otherOutlets)
                {
                    var (otherChefs, _) = ExtractStaffLabelsFromJson(other.AdminContactJson);
                    if (otherChefs.Any(oc => NormalizeStaffNameKey(oc) == chefKey))
                    {
                        var displayChef = matchedOption?.FullName ?? StripRoleSuffix(rawChef);
                        return $"Chef '{displayChef}' is already assigned to outlet '{other.Name}'. One chef cannot be assigned to two outlets.";
                    }
                }
            }

            foreach (var rawCashier in cashierLabels)
            {
                var cashierKey = NormalizeStaffNameKey(rawCashier);
                if (string.IsNullOrEmpty(cashierKey)) continue;

                var matchedOption = FindMatchingStaffOption(staffOptions, rawCashier);
                if (matchedOption?.UserId > 0)
                {
                    var dbConflict = activeDbAssignments.FirstOrDefault(a =>
                        a.UserId == matchedOption.UserId.Value &&
                        a.Role.ToLower().Contains("cashier"));
                    if (dbConflict != null)
                    {
                        return $"Cashier '{matchedOption.FullName}' is already assigned to outlet '{dbConflict.Name}'. One cashier cannot be assigned to two outlets.";
                    }
                }

                foreach (var other in otherOutlets)
                {
                    var (_, otherCashiers) = ExtractStaffLabelsFromJson(other.AdminContactJson);
                    if (otherCashiers.Any(oc => NormalizeStaffNameKey(oc) == cashierKey))
                    {
                        var displayCashier = matchedOption?.FullName ?? StripRoleSuffix(rawCashier);
                        return $"Cashier '{displayCashier}' is already assigned to outlet '{other.Name}'. One cashier cannot be assigned to two outlets.";
                    }
                }
            }

            return null;
        }

        public async Task SyncOutletStaffAssignmentsAsync(int campusId, int collegeId, int outletId, string? adminContactJson)
        {
            if (outletId <= 0) return;

            var (chefLabels, cashierLabels) = ExtractStaffLabelsFromJson(adminContactJson);
            var servingLabels = ExtractServingStaffLabelsFromJson(adminContactJson);
            var servingIds = ExtractServingStaffUserIdsFromJson(adminContactJson);
            var staffOptions = (await GetCanteenStaffOptionsAsync(campusId)).ToList();

            var chefUserId = chefLabels
                .Select(lbl => FindMatchingStaffOption(staffOptions, lbl)?.UserId)
                .FirstOrDefault(uid => uid.HasValue && uid.Value > 0);
            var cashierUserId = cashierLabels
                .Select(lbl => FindMatchingStaffOption(staffOptions, lbl)?.UserId)
                .FirstOrDefault(uid => uid.HasValue && uid.Value > 0);
            var servingUserId = servingIds.FirstOrDefault(uid => uid > 0);
            servingUserId = servingUserId > 0 ? servingUserId : servingLabels
                .Select(lbl => FindMatchingStaffOption(staffOptions, lbl)?.UserId)
                .FirstOrDefault(uid => uid.HasValue && uid.Value > 0) ?? 0;

            var existingAssignments = await _context.CanteenStaffAssignments
                .Where(a => a.OutletId == outletId)
                .ToListAsync();
            var allAssignments = await _context.CanteenStaffAssignments
                .Where(a => a.CollegeId == collegeId)
                .ToListAsync();

            void SyncRole(string roleName, long? targetUserId)
            {
                foreach (var row in existingAssignments.Where(a => string.Equals(a.Role, roleName, StringComparison.OrdinalIgnoreCase)))
                {
                    if (!targetUserId.HasValue || row.UserId != targetUserId.Value)
                    {
                        row.IsActive = false;
                        row.UpdatedAt = DateTime.UtcNow;
                    }
                    else
                    {
                        row.IsActive = true;
                        row.UpdatedAt = DateTime.UtcNow;
                    }
                }

                if (targetUserId.HasValue && targetUserId.Value > 0)
                {
                    var reusable = allAssignments.FirstOrDefault(a =>
                        a.UserId == targetUserId.Value &&
                        string.Equals(a.Role, roleName, StringComparison.OrdinalIgnoreCase));

                    if (reusable != null)
                    {
                        reusable.CollegeId = collegeId > 0 ? collegeId : throw new InvalidOperationException("College scope is required for canteen staff assignment.");
                        reusable.CampusId = campusId > 0 ? campusId : null;
                        reusable.OutletId = outletId;
                        reusable.IsActive = true;
                        reusable.UpdatedAt = DateTime.UtcNow;
                    }
                    else
                    {
                        _context.CanteenStaffAssignments.Add(new CanteenStaffAssignment
                        {
                            CollegeId = collegeId > 0 ? collegeId : throw new InvalidOperationException("College scope is required for canteen staff assignment."),
                            CampusId = campusId > 0 ? campusId : null,
                            OutletId = outletId,
                            UserId = targetUserId.Value,
                            Role = roleName,
                            IsActive = true,
                            AssignedAt = DateTime.UtcNow
                        });
                    }
                }
            }

            SyncRole("Chef", chefUserId);
            SyncRole("Cashier", cashierUserId);
            SyncRole("Serving/Pickup Staff", servingUserId > 0 ? servingUserId : null);

            await _context.SaveChangesAsync();
        }

        private static List<string> ExtractServingStaffLabelsFromJson(string? adminContactJson)
        {
            var labels = new List<string>();
            if (string.IsNullOrWhiteSpace(adminContactJson)) return labels;
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(adminContactJson);
                if (!doc.RootElement.TryGetProperty("assignedStaff", out var staffArr) || staffArr.ValueKind != System.Text.Json.JsonValueKind.Array)
                    return labels;
                foreach (var item in staffArr.EnumerateArray())
                {
                    if (item.ValueKind != System.Text.Json.JsonValueKind.Object) continue;
                    var role = item.TryGetProperty("role", out var roleEl) && roleEl.ValueKind == System.Text.Json.JsonValueKind.String
                        ? roleEl.GetString() ?? string.Empty : string.Empty;
                    var name = item.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == System.Text.Json.JsonValueKind.String
                        ? nameEl.GetString()?.Trim() : null;
                    if (!string.IsNullOrWhiteSpace(name) &&
                        (role.Contains("serving", StringComparison.OrdinalIgnoreCase) ||
                         role.Contains("pickup", StringComparison.OrdinalIgnoreCase) ||
                         role.Contains("canteen staff", StringComparison.OrdinalIgnoreCase)))
                        labels.Add(name);
                }
            }
            catch { }
            return labels.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        }

        private static List<long> ExtractServingStaffUserIdsFromJson(string? adminContactJson)
        {
            var ids = new List<long>();
            if (string.IsNullOrWhiteSpace(adminContactJson)) return ids;
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(adminContactJson);
                if (!doc.RootElement.TryGetProperty("assignedStaff", out var staffArr) || staffArr.ValueKind != System.Text.Json.JsonValueKind.Array)
                    return ids;
                foreach (var item in staffArr.EnumerateArray())
                {
                    if (item.ValueKind != System.Text.Json.JsonValueKind.Object) continue;
                    var role = item.TryGetProperty("role", out var roleEl) && roleEl.ValueKind == System.Text.Json.JsonValueKind.String
                        ? roleEl.GetString() ?? string.Empty : string.Empty;
                    if (!(role.Contains("serving", StringComparison.OrdinalIgnoreCase) ||
                          role.Contains("pickup", StringComparison.OrdinalIgnoreCase) ||
                          role.Contains("canteen staff", StringComparison.OrdinalIgnoreCase))) continue;
                    if (item.TryGetProperty("userId", out var idEl) && idEl.TryGetInt64(out var id) && id > 0) ids.Add(id);
                }
            }
            catch { }
            return ids.Distinct().ToList();
        }

        private static string StripRoleSuffix(string? raw)
        {
            var s = (raw ?? string.Empty).Trim();
            var parenIdx = s.IndexOf('(');
            if (parenIdx > 0) s = s.Substring(0, parenIdx).Trim();
            return string.Join(' ', s.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        }

        private static string NormalizeStaffNameKey(string? raw) => StripRoleSuffix(raw).ToLowerInvariant();

        private static CanteenStaffOptionDto? FindMatchingStaffOption(IEnumerable<CanteenStaffOptionDto> options, string rawLabel)
        {
            var exact = rawLabel.Trim();
            var key = NormalizeStaffNameKey(rawLabel);
            return options.FirstOrDefault(o =>
                string.Equals(o.DisplayLabel?.Trim(), exact, StringComparison.OrdinalIgnoreCase) ||
                NormalizeStaffNameKey(o.FullName) == key);
        }

        private static (List<string> Chefs, List<string> Cashiers) ExtractStaffLabelsFromJson(string? adminContactJson)
        {
            var chefs = new List<string>();
            var cashiers = new List<string>();
            if (string.IsNullOrWhiteSpace(adminContactJson)) return (chefs, cashiers);

            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(adminContactJson);
                var root = doc.RootElement;
                if (root.ValueKind != System.Text.Json.JsonValueKind.Object) return (chefs, cashiers);

                void TryAdd(List<string> list, string propName)
                {
                    if (root.TryGetProperty(propName, out var el) && el.ValueKind == System.Text.Json.JsonValueKind.String)
                    {
                        var val = el.GetString()?.Trim();
                        if (!string.IsNullOrWhiteSpace(val) && !list.Contains(val, StringComparer.OrdinalIgnoreCase))
                            list.Add(val);
                    }
                }

                TryAdd(chefs, "assignedChef");
                TryAdd(chefs, "chef");
                TryAdd(cashiers, "assignedCashier");
                TryAdd(cashiers, "cashier");

                if (root.TryGetProperty("assignedStaff", out var staffArr) && staffArr.ValueKind == System.Text.Json.JsonValueKind.Array)
                {
                    foreach (var item in staffArr.EnumerateArray())
                    {
                        if (item.ValueKind != System.Text.Json.JsonValueKind.Object) continue;
                        var name = item.TryGetProperty("name", out var nEl) && nEl.ValueKind == System.Text.Json.JsonValueKind.String
                            ? nEl.GetString()?.Trim()
                            : null;
                        var role = item.TryGetProperty("role", out var rEl) && rEl.ValueKind == System.Text.Json.JsonValueKind.String
                            ? (rEl.GetString() ?? string.Empty).ToLowerInvariant()
                            : string.Empty;
                        if (string.IsNullOrWhiteSpace(name)) continue;

                        if (role.Contains("chef") || role.Contains("cook") || role.Contains("kitchen"))
                        {
                            if (!chefs.Contains(name, StringComparer.OrdinalIgnoreCase)) chefs.Add(name);
                        }
                        else if (role.Contains("cashier") || role.Contains("billing"))
                        {
                            if (!cashiers.Contains(name, StringComparer.OrdinalIgnoreCase)) cashiers.Add(name);
                        }
                    }
                }
            }
            catch
            {
                // Ignore malformed JSON
            }

            return (chefs, cashiers);
        }

        public async Task<CanteenOutlet?> GetAssignedOutletForUserAsync(int userId, int campusId, string? userFullName = null, string? userEmail = null)
        {
            // Use the tenant connection for the authoritative assignment lookup.
            // This avoids EF model/navigation differences across older tenant schemas.
            using (var connection = _dbConnectionFactory.CreateConnection())
            {
                const string assignmentSql = @"
                    SELECT o.OutletId, o.CollegeId, o.CampusId, o.Code, o.Name, o.Location,
                           o.OpenTime, o.CloseTime, o.FssaiLicenseNo, o.FssaiValidTill,
                           o.ContactNumber, o.Status, o.IsOrderAcceptanceEnabled,
                           o.WorkingDays, o.AdminContactJson, o.CreatedAt, o.UpdatedAt
                    FROM CanteenStaffAssignments a
                    INNER JOIN CanteenOutlets o ON o.OutletId = a.OutletId
                    WHERE a.UserId = @UserId
                      AND a.CollegeId = @CollegeId
                      AND a.IsActive = 1
                      AND o.CollegeId = @CollegeId
                      AND o.Status = 'Active'
                      AND o.Code <> 'WH-01'
                      AND (@CampusId <= 0 OR o.CampusId = @CampusId OR o.CampusId IS NULL)
                    ORDER BY COALESCE(a.UpdatedAt, a.AssignedAt) DESC, a.AssignmentId DESC
                    LIMIT 1";

                var direct = await connection.QueryFirstOrDefaultAsync<CanteenOutlet>(assignmentSql, new
                {
                    UserId = userId,
                    CollegeId = CurrentCollegeId(),
                    CampusId = campusId
                });
                if (direct != null) return direct;
            }

            var userIds = new HashSet<long>();
            if (userId > 0) userIds.Add(userId);
            if (!string.IsNullOrWhiteSpace(userEmail) || !string.IsNullOrWhiteSpace(userFullName))
            {
                var matchedIds = await _context.Users.AsNoTracking()
                    .Where(u => (!string.IsNullOrWhiteSpace(userEmail) && u.Email == userEmail) ||
                                (!string.IsNullOrWhiteSpace(userFullName) && u.FullName == userFullName))
                    .Select(u => u.UserId)
                    .ToListAsync();
                foreach (var id in matchedIds) userIds.Add(id);
            }

            if (userIds.Count > 0)
            {
                var assigned = await (
                    from a in _context.CanteenStaffAssignments.AsNoTracking()
                    join o in _context.CanteenOutlets.AsNoTracking().Include(x => x.Settings) on a.OutletId equals o.OutletId
                    where userIds.Contains(a.UserId)
                       && a.CollegeId == CurrentCollegeId()
                       && a.IsActive
                       && o.Code != "WH-01"
                       && o.Status == "Active"
                       && o.CollegeId == CurrentCollegeId()
                       && (campusId <= 0 || o.CampusId == campusId || o.CampusId == null)
                    orderby (a.UpdatedAt ?? a.AssignedAt) descending
                    select o
                ).FirstOrDefaultAsync();

                if (assigned != null)
                {
                    return assigned;
                }
            }

            // Fallback: check AdminContactJson on campus outlets in case assignment predates CanteenStaffAssignments sync
            var nameKey = NormalizeStaffNameKey(userFullName);
            var emailKey = (userEmail ?? string.Empty).Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(nameKey) && string.IsNullOrEmpty(emailKey))
            {
                return null;
            }

            var campusOutlets = await _context.CanteenOutlets
                .AsNoTracking()
                .Include(o => o.Settings)
                .Where(o => o.CampusId == campusId && o.Code != "WH-01")
                .ToListAsync();

            foreach (var o in campusOutlets)
            {
                if (string.IsNullOrWhiteSpace(o.AdminContactJson)) continue;
                var (chefs, cashiers) = ExtractStaffLabelsFromJson(o.AdminContactJson);
                var allLabels = chefs.Concat(cashiers);
                if (!string.IsNullOrEmpty(nameKey) && allLabels.Any(l => NormalizeStaffNameKey(l) == nameKey))
                {
                    return o;
                }
                if (!string.IsNullOrEmpty(emailKey) && o.AdminContactJson.ToLowerInvariant().Contains(emailKey))
                {
                    return o;
                }
            }

            return null;
        }
    }
}


