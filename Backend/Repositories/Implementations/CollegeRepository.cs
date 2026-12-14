using System.Data;
using System.Data.Common;
using BTech.Data;
using BTech.DTOs.College;
using BTech.Models;
using BTech.Services;
using BTech.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace BTech.Repositories.Implementations
{
    /// <summary>
    /// College profiles use the existing MySQL procedures, with a separate organization contact field.
    /// </summary>
    public class CollegeRepository : ICollegeRepository
    {
        private readonly ApplicationDbContext _context;
        private readonly IHttpContextAccessor _http;
        private readonly BTech.MultiTenancy.ITenantContext _tenantContext;
        private readonly BTech.MultiTenancy.IMasterConnectionFactory _masterFactory;
        private CollegeManagementScope Scope => CollegeManagementScope.From(_http.HttpContext);

        public CollegeRepository(
            ApplicationDbContext context,
            IHttpContextAccessor http,
            BTech.MultiTenancy.ITenantContext tenantContext,
            BTech.MultiTenancy.IMasterConnectionFactory masterFactory)
        {
            _context = context;
            _http = http;
            _tenantContext = tenantContext;
            _masterFactory = masterFactory;
        }

        // =====================================================
        // GET BY ID
        // =====================================================

        public async Task<College?> GetByIdAsync(
            long collegeId)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                return await Dapper.SqlMapper.QueryFirstOrDefaultAsync<College>(
                    masterConn,
                    """
                    SELECT
                        college_id AS CollegeId,
                        college_name AS CollegeName,
                        college_code AS CollegeCode,
                        contact_person AS ContactPerson,
                        email AS Email,
                        phone AS Mobile,
                        address AS AddressLine1,
                        city AS City,
                        state AS State,
                        country AS Country,
                        status AS Status,
                        created_by AS CreatedBy,
                        created_at AS CreatedAt,
                        updated_at AS UpdatedAt,
                        deleted_at AS DeletedAt
                    FROM colleges
                    WHERE college_id = @CollegeId AND deleted_at IS NULL
                    LIMIT 1;
                    """,
                    new { CollegeId = collegeId });
            }

            var result = await ExecuteSingleAsync("sp_College_GetById", ("p_college_id", collegeId));
            if (result == null || !Scope.CanAccess(result)) return null;
            await LoadContactPeopleAsync([result]);
            return result;
        }

        // =====================================================
        // GET BY CODE
        // =====================================================

        public async Task<College?> GetByCodeAsync(
            string collegeCode)
        {
            var result = await ExecuteSingleAsync("sp_College_GetByCode", ("p_college_code", collegeCode));
            return result != null && Scope.CanAccess(result) ? result : null;
        }

        // =====================================================
        // GET ALL
        // =====================================================

        public async Task<IEnumerable<College>> GetAllAsync(
            string? search = null,
            sbyte? status = null)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                var q = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim()}%";
                return (await Dapper.SqlMapper.QueryAsync<College>(
                    masterConn,
                    """
                    SELECT
                        college_id AS CollegeId,
                        college_name AS CollegeName,
                        college_code AS CollegeCode,
                        contact_person AS ContactPerson,
                        email AS Email,
                        phone AS Mobile,
                        address AS AddressLine1,
                        city AS City,
                        state AS State,
                        country AS Country,
                        status AS Status,
                        created_by AS CreatedBy,
                        created_at AS CreatedAt,
                        updated_at AS UpdatedAt,
                        deleted_at AS DeletedAt
                    FROM colleges
                    WHERE deleted_at IS NULL
                      AND (@Status IS NULL OR status = @Status)
                      AND (@Query IS NULL OR college_name LIKE @Query OR college_code LIKE @Query OR city LIKE @Query)
                    ORDER BY college_id DESC;
                    """,
                    new { Status = status, Query = q })).ToList();
            }

            var items =
                new List<College>();

            await WithCommandAsync(
                "sp_College_GetAllVisible",
                async command =>
                {
                    AddScopeParameters(command);
                    AddParameter(
                        command,
                        "p_search",
                        search);

                    AddParameter(
                        command,
                        "p_status",
                        status);

                    await using var reader =
                        await command.ExecuteReaderAsync();

                    while (await reader.ReadAsync())
                    {
                        items.Add(
                            MapCollege(reader));
                    }
                });

            await LoadContactPeopleAsync(items);
            return items;
        }

        // =====================================================
        // SEARCH
        // =====================================================

        public async Task<(
            IEnumerable<College> Items,
            int TotalCount)> SearchAsync(
                CollegeSearchFilterDto filter)
        {
            if (_tenantContext.IsMasterScope)
            {
                var all = (await GetAllAsync(filter.Query, filter.Status)).ToList();
                var page = Math.Max(1, filter.PageNumber);
                var size = Math.Max(1, filter.PageSize);
                var paged = all.Skip((page - 1) * size).Take(size).ToList();
                return (paged, all.Count);
            }

            var items =
                new List<College>();

            var totalCount = 0;

            await WithCommandAsync(
                "sp_College_SearchVisible",
                async command =>
                {
                    AddScopeParameters(command);
                    AddParameter(
                        command,
                        "p_query",
                        filter.Query);

                    AddParameter(
                        command,
                        "p_college_type",
                        filter.CollegeType);

                    AddParameter(
                        command,
                        "p_university_name",
                        filter.UniversityName);

                    AddParameter(
                        command,
                        "p_city",
                        filter.City);

                    AddParameter(
                        command,
                        "p_state",
                        filter.State);

                    AddParameter(
                        command,
                        "p_status",
                        filter.Status);

                    AddParameter(
                        command,
                        "p_page_number",
                        filter.PageNumber);

                    AddParameter(
                        command,
                        "p_page_size",
                        filter.PageSize);

                    AddParameter(
                        command,
                        "p_sort_by",
                        filter.SortBy);

                    AddParameter(
                        command,
                        "p_sort_direction",
                        filter.SortDirection);

                    await using var reader =
                        await command.ExecuteReaderAsync();

                    while (await reader.ReadAsync())
                    {
                        items.Add(
                            MapCollege(reader));
                    }

                    if (await reader.NextResultAsync() &&
                        await reader.ReadAsync())
                    {
                        totalCount =
                            Convert.ToInt32(
                                reader["total_count"]);
                    }
                });

            await LoadContactPeopleAsync(items);
            return (
                items,
                totalCount);
        }

        // =====================================================
        // CREATE
        // =====================================================

        public async Task<College> AddAsync(
            College college)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var created = await ExecuteSingleAsync(
                    "sp_College_Create", CollegeParameters(college, false))
                    ?? throw new InvalidOperationException("College could not be created.");

                await WithCommandAsync("sp_College_ProvisionCreatorAccess", async command =>
                {
                    AddParameter(command, "p_college_id", created.CollegeId);
                    AddParameter(command, "p_user_id", college.CreatedBy);
                    await command.ExecuteNonQueryAsync();
                });
                await transaction.CommitAsync();
                return created;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        // =====================================================
        // UPDATE
        // =====================================================

        public async Task UpdateAsync(
            College college, bool updateContactPerson = false)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                var rows = await Dapper.SqlMapper.ExecuteAsync(
                    masterConn,
                    """
                    UPDATE colleges
                    SET college_name = @CollegeName,
                        college_code = @CollegeCode,
                        contact_person = @ContactPerson,
                        email = @Email,
                        phone = @Mobile,
                        address = @AddressLine1,
                        city = @City,
                        state = @State,
                        country = @Country,
                        updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId AND deleted_at IS NULL;

                    UPDATE tenants
                    SET college_name = @CollegeName,
                        college_code = @CollegeCode,
                        updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId;
                    """,
                    new
                    {
                        college.CollegeId,
                        college.CollegeName,
                        college.CollegeCode,
                        college.ContactPerson,
                        college.Email,
                        college.Mobile,
                        college.AddressLine1,
                        college.City,
                        college.State,
                        college.Country
                    });

                if (rows == 0)
                {
                    throw new InvalidOperationException($"College with ID {college.CollegeId} was not found.");
                }
                return;
            }

            if (!Scope.CanAccess(college)) throw new UnauthorizedAccessException();
            await using var transaction = updateContactPerson ? await _context.Database.BeginTransactionAsync() : null;
            var updated =
                await ExecuteSingleAsync(
                    "sp_College_Update",
                    CollegeParameters(
                        college,
                        true));

            if (updated == null)
            {
                throw new InvalidOperationException(
                    $"College with ID {college.CollegeId} was not found.");
            }

            if (transaction != null)
            {
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $"UPDATE colleges SET contact_person = {college.ContactPerson} WHERE college_id = {college.CollegeId} AND deleted_at IS NULL");
                await transaction.CommitAsync();
            }
            updated.ContactPerson = college.ContactPerson;
            CopyValues(updated, college);
        }

        private async Task LoadContactPeopleAsync(IReadOnlyCollection<College> colleges)
        {
            if (colleges.Count == 0) return;
            var ids = colleges.Select(college => college.CollegeId).ToArray();
            var contacts = await _context.Database.SqlQueryRaw<OrganizationContact>(
                    "SELECT college_id AS CollegeId, contact_person AS ContactPerson FROM colleges")
                .Where(row => ids.Contains(row.CollegeId))
                .ToDictionaryAsync(row => row.CollegeId, row => row.ContactPerson);
            foreach (var college in colleges)
                college.ContactPerson = contacts.GetValueOrDefault(college.CollegeId);
        }

        public sealed class OrganizationContact
        {
            public long CollegeId { get; set; }
            public string? ContactPerson { get; set; }
        }

        // =====================================================
        // UPDATE STATUS
        // =====================================================

        public async Task<College?> UpdateStatusAsync(
            long collegeId,
            sbyte status,
            long? updatedBy)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                await Dapper.SqlMapper.ExecuteAsync(
                    masterConn,
                    """
                    UPDATE colleges
                    SET status = @Status, updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId AND deleted_at IS NULL;

                    UPDATE tenants
                    SET status = @TenantStatus, updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId;
                    """,
                    new { CollegeId = collegeId, Status = status, TenantStatus = status == 1 ? "ACTIVE" : "SUSPENDED" });
                return await GetByIdAsync(collegeId);
            }

            if (await GetByIdAsync(collegeId) == null) return null;
            return await ExecuteSingleAsync(
                "sp_College_UpdateStatus",
                ("p_college_id", collegeId),
                ("p_status", status),
                ("p_updated_by", updatedBy));
        }

        // =====================================================
        // SOFT DELETE
        // SP: sp_College_Delete
        // =====================================================

        public async Task<bool> DeleteAsync(
            long collegeId,
            long? deletedBy)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                var affected = await Dapper.SqlMapper.ExecuteAsync(
                    masterConn,
                    """
                    UPDATE colleges
                    SET status = 0, deleted_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId AND deleted_at IS NULL;

                    UPDATE tenants
                    SET status = 'ARCHIVED', updated_at = UTC_TIMESTAMP()
                    WHERE college_id = @CollegeId;
                    """,
                    new { CollegeId = collegeId });
                return affected > 0;
            }

            if (await GetByIdAsync(collegeId) == null) return false;
            var deleted = false;

            await WithCommandAsync(
                "sp_College_Delete",
                async command =>
                {
                    AddParameter(
                        command,
                        "p_college_id",
                        collegeId);

                    AddParameter(
                        command,
                        "p_deleted_by",
                        deletedBy);

                    var result =
                        await command.ExecuteScalarAsync();

                    deleted =
                        result != null &&
                        result != DBNull.Value &&
                        Convert.ToInt32(result) == 1;
                });

            return deleted;
        }

        // =====================================================
        // CHECK COLLEGE CODE
        // =====================================================

        public async Task<bool> ExistsCodeAsync(
            string collegeCode,
            long? excludeId = null)
        {
            if (_tenantContext.IsMasterScope)
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                var count = await Dapper.SqlMapper.ExecuteScalarAsync<int>(
                    masterConn,
                    """
                    SELECT COUNT(*) FROM colleges
                    WHERE UPPER(college_code) = UPPER(@Code)
                      AND deleted_at IS NULL
                      AND (@ExcludeId IS NULL OR college_id <> @ExcludeId);
                    """,
                    new { Code = collegeCode.Trim(), ExcludeId = excludeId });
                return count > 0;
            }

            var exists = false;

            await WithCommandAsync(
                "sp_College_CodeExists",
                async command =>
                {
                    AddParameter(
                        command,
                        "p_college_code",
                        collegeCode);

                    AddParameter(
                        command,
                        "p_exclude_id",
                        excludeId);

                    var value =
                        await command.ExecuteScalarAsync();

                    exists =
                        value != null &&
                        value != DBNull.Value &&
                        Convert.ToInt32(value) == 1;
                });

            return exists;
        }

        // =====================================================
        // EXECUTE PROCEDURE RETURNING ONE COLLEGE
        // =====================================================

        internal async Task<College?> ExecuteSingleAsync(
            string procedure,
            params (
                string Name,
                object? Value)[] parameters)
        {
            College? result = null;

            await WithCommandAsync(
                procedure,
                async command =>
                {
                    foreach (var parameter in parameters)
                    {
                        AddParameter(
                            command,
                            parameter.Name,
                            parameter.Value);
                    }

                    await using var reader =
                        await command.ExecuteReaderAsync();

                    if (await reader.ReadAsync())
                    {
                        result =
                            MapCollege(reader);
                    }
                });

            return result;
        }

        // =====================================================
        // COMMAND HELPER
        // =====================================================

        internal async Task WithCommandAsync(
            string procedure,
            Func<DbCommand, Task> action)
        {
            var connection =
                _context.Database.GetDbConnection();

            var shouldClose =
                connection.State !=
                ConnectionState.Open;

            if (shouldClose)
            {
                await connection.OpenAsync();
            }

            try
            {
                await using var command =
                    connection.CreateCommand();

                command.CommandText =
                    procedure;

                command.CommandType =
                    CommandType.StoredProcedure;
                command.Transaction = _context.Database.CurrentTransaction?.GetDbTransaction();

                await action(command);
            }
            finally
            {
                if (shouldClose)
                {
                    await connection.CloseAsync();
                }
            }
        }

        // =====================================================
        // PARAMETER HELPER
        // =====================================================

        private void AddScopeParameters(DbCommand command)
        {
            var scope = Scope;
            AddParameter(command, "p_actor_user_id", scope.UserId);
            AddParameter(command, "p_assigned_college_id", scope.AssignedCollegeId);
            AddParameter(command, "p_allow_creator", false);
            AddParameter(command, "p_unrestricted", scope.IsSuperAdmin);
        }

        internal static void AddParameter(
            DbCommand command,
            string name,
            object? value)
        {
            var parameter =
                command.CreateParameter();

            parameter.ParameterName =
                name;

            parameter.Value =
                value ?? DBNull.Value;

            command.Parameters.Add(
                parameter);
        }

        // =====================================================
        // COLLEGE CREATE/UPDATE PARAMETERS
        // =====================================================

        internal static (
            string Name,
            object? Value)[] CollegeParameters(
                College college,
                bool includeId)
        {
            var values =
                new List<(string, object?)>();

            if (includeId)
            {
                values.Add(
                    (
                        "p_college_id",
                        college.CollegeId
                    ));
            }

            values.AddRange(
                new (string, object?)[]
                {
                    (
                        "p_college_code",
                        college.CollegeCode
                    ),
                    (
                        "p_college_name",
                        college.CollegeName
                    ),
                    (
                        "p_college_type",
                        college.CollegeType
                    ),
                    (
                        "p_university_name",
                        college.UniversityName
                    ),
                    (
                        "p_email",
                        college.Email
                    ),
                    (
                        "p_mobile",
                        college.Mobile
                    ),
                    (
                        "p_phone",
                        college.Phone
                    ),
                    (
                        "p_principal",
                        college.Principal
                    ),
                    (
                        "p_principal_email",
                        college.PrincipalEmail
                    ),
                    (
                        "p_principal_contact",
                        college.PrincipalContact
                    ),
                    (
                        "p_alternate_contact_number",
                        college.AlternateContactNumber
                    ),
                    (
                        "p_accreditation_status",
                        college.AccreditationStatus
                    ),
                    (
                        "p_accreditation_body",
                        college.AccreditationBody
                    ),
                    (
                        "p_accreditation_grade",
                        college.AccreditationGrade
                    ),
                    (
                        "p_accreditation_number",
                        college.AccreditationNumber
                    ),
                    (
                        "p_valid_from",
                        college.ValidFrom
                    ),
                    (
                        "p_valid_until",
                        college.ValidUntil
                    ),
                    (
                        "p_address_line1",
                        college.AddressLine1
                    ),
                    (
                        "p_address_line2",
                        college.AddressLine2
                    ),
                    (
                        "p_city",
                        college.City
                    ),
                    (
                        "p_area",
                        college.Area
                    ),
                    (
                        "p_district",
                        college.District
                    ),
                    (
                        "p_state",
                        college.State
                    ),
                    (
                        "p_country",
                        college.Country
                    ),
                    (
                        "p_pincode",
                        college.Pincode
                    ),
                    (
                        "p_website",
                        college.Website
                    ),
                    (
                        "p_academic_year_id",
                        college.AcademicYearId
                    ),
                    (
                        "p_timezone",
                        college.Timezone
                    ),
                    (
                        "p_currency_code",
                        college.CurrencyCode
                    ),
                    (
                        "p_logo_path",
                        college.LogoPath
                    ),
                    (
                        "p_status",
                        college.Status
                    ),
                    (
                        includeId
                            ? "p_updated_by"
                            : "p_created_by",

                        includeId
                            ? college.UpdatedBy
                            : college.CreatedBy
                    )
                });

            return values.ToArray();
        }

        // =====================================================
        // DATABASE RESULT TO COLLEGE MODEL
        // =====================================================

        private static College MapCollege(
            DbDataReader reader)
        {
            return new College
            {
                CollegeId =
                    reader.GetInt64(
                        reader.GetOrdinal(
                            "college_id")),

                CollegeCode =
                    reader.GetString(
                        reader.GetOrdinal(
                            "college_code")),

                CollegeName =
                    reader.GetString(
                        reader.GetOrdinal(
                            "college_name")),

                CollegeType =
                    GetString(
                        reader,
                        "college_type"),

                UniversityName =
                    GetString(
                        reader,
                        "university_name"),

                Email =
                    GetString(
                        reader,
                        "email"),

                Mobile =
                    GetString(
                        reader,
                        "mobile"),

                Phone =
                    GetString(
                        reader,
                        "phone"),

                Principal =
                    GetString(
                        reader,
                        "principal"),

                PrincipalEmail =
                    GetString(
                        reader,
                        "principal_email"),

                PrincipalContact =
                    GetString(
                        reader,
                        "principal_contact"),

                AlternateContactNumber =
                    GetString(
                        reader,
                        "alternate_contact_number"),

                AccreditationStatus =
                    GetString(
                        reader,
                        "accreditation_status"),

                AccreditationBody =
                    GetString(
                        reader,
                        "accreditation_body"),

                AccreditationGrade =
                    GetString(
                        reader,
                        "accreditation_grade"),

                AccreditationNumber =
                    GetString(
                        reader,
                        "accreditation_number"),

                ValidFrom =
                    GetDateOnly(
                        reader,
                        "valid_from"),

                ValidUntil =
                    GetDateOnly(
                        reader,
                        "valid_until"),

                AddressLine1 =
                    GetString(
                        reader,
                        "address_line1"),

                AddressLine2 =
                    GetString(
                        reader,
                        "address_line2"),

                City =
                    GetString(
                        reader,
                        "city"),

                Area =
                    GetString(
                        reader,
                        "area"),

                District =
                    GetString(
                        reader,
                        "district"),

                State =
                    GetString(
                        reader,
                        "state"),

                Country =
                    GetString(
                        reader,
                        "country"),

                Pincode =
                    GetString(
                        reader,
                        "pincode"),

                Website =
                    GetString(
                        reader,
                        "website"),

                AcademicYearId =
                    GetInt64(
                        reader,
                        "academic_year_id"),

                Timezone =
                    GetString(
                        reader,
                        "timezone")
                    ?? "Asia/Kolkata",

                CurrencyCode =
                    GetString(
                        reader,
                        "currency_code")
                    ?? "INR",

                LogoPath =
                    GetString(
                        reader,
                        "logo_path"),

                Status =
                    Convert.ToSByte(
                        reader["status"]),

                CreatedAt =
                    reader.GetDateTime(
                        reader.GetOrdinal(
                            "created_at")),

                CreatedBy =
                    GetInt64(
                        reader,
                        "created_by"),

                UpdatedAt =
                    GetDateTime(
                        reader,
                        "updated_at"),

                UpdatedBy =
                    GetInt64(
                        reader,
                        "updated_by"),

                DeletedAt =
                    GetDateTime(
                        reader,
                        "deleted_at"),

                DeletedBy =
                    GetInt64(
                        reader,
                        "deleted_by")
            };
        }

        private static string? GetString(
            DbDataReader reader,
            string name)
        {
            return reader.IsDBNull(
                reader.GetOrdinal(name))
                ? null
                : reader.GetString(
                    reader.GetOrdinal(name));
        }

        private static long? GetInt64(
            DbDataReader reader,
            string name)
        {
            return reader.IsDBNull(
                reader.GetOrdinal(name))
                ? null
                : reader.GetInt64(
                    reader.GetOrdinal(name));
        }

        private static DateTime? GetDateTime(
            DbDataReader reader,
            string name)
        {
            return reader.IsDBNull(
                reader.GetOrdinal(name))
                ? null
                : reader.GetDateTime(
                    reader.GetOrdinal(name));
        }

        private static DateOnly? GetDateOnly(
            DbDataReader reader,
            string name)
        {
            var ordinal =
                reader.GetOrdinal(name);

            return reader.IsDBNull(ordinal)
                ? null
                : DateOnly.FromDateTime(
                    reader.GetDateTime(ordinal));
        }

        private static void CopyValues(
            College source,
            College target)
        {
            foreach (
                var property in typeof(College)
                    .GetProperties()
                    .Where(property =>
                        property.CanRead &&
                        property.CanWrite))
            {
                property.SetValue(
                    target,
                    property.GetValue(source));
            }
        }
    }
}
