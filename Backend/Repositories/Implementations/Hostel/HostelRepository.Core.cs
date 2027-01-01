using System.Data;
using System.Globalization;
using System.Text.Json;
using BTech.DTOs.Hostel;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations.Hostel;

public sealed partial class HostelRepository(
    ITenantConnectionFactory tenantConnections,
    ILogger<HostelRepository> logger) : IHostelRepository
{
    private static readonly string[] ValidBlockStatuses = ["Active", "Maintenance", "Inactive"];
    private static readonly string[] ValidBlockTypes = ["Boys Hostel", "Girls Hostel", "Co-Ed Hostel"];
    private static readonly string[] ValidRoomTypes = ["Single", "Double", "Triple", "Quad"];
    private static readonly string[] ValidAcTypes = ["AC", "Non-AC"];
    private static readonly string[] ValidBedStatuses = ["Available", "Occupied", "Maintenance"];
    private static readonly string[] ValidMessPlans = ["Veg", "Non-Veg", "Veg + Egg"];
    private static readonly string[] ValidAttendanceStatuses = ["Present", "Absent", "Outpass", "Medical"];
    private static readonly string[] ValidOutpassTypes = ["Day Out", "Home Outpass", "Medical Leave", "Emergency"];
    private static readonly string[] ValidOutpassStatuses = ["Pending", "Out", "Overdue", "Returned", "Rejected"];
    private static readonly string[] ValidComplaintPriorities = ["Urgent", "High", "Normal", "Low"];
    private static readonly string[] ValidComplaintStatuses = ["Open", "Assigned", "In Progress", "Resolved"];
    private static readonly string[] ValidPaymentModes = ["UPI", "NEFT", "Card", "Cash"];

    private static readonly Dictionary<string, int> DayOrders = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Monday"] = 1,
        ["Tuesday"] = 2,
        ["Wednesday"] = 3,
        ["Thursday"] = 4,
        ["Friday"] = 5,
        ["Saturday"] = 6,
        ["Sunday"] = 7
    };

    private async Task<T> WithConnectionAsync<T>(HostelScope scope, Func<MySqlConnection, Task<T>> action, CancellationToken ct)
    {
        try
        {
            await using var db = await tenantConnections.OpenConnectionForCollegeAsync(scope.CollegeId, ct);
            return await action(db);
        }
        catch (MySqlException ex) when (ex.Number == 1062)
        {
            throw new ContractException(409, "HOSTEL_DUPLICATE", "A record with the same code or unique identifier already exists in this college.");
        }
        catch (MySqlException ex) when (ex.Number == 1451)
        {
            throw new ContractException(409, "HOSTEL_IN_USE", "This record is referenced by active hostel records and cannot be deleted.");
        }
        catch (MySqlException ex) when (ex.Number == 1452)
        {
            throw new ContractException(400, "HOSTEL_INVALID_REFERENCE", "Referenced hostel block, room, bed, or resident does not exist.");
        }
        catch (MySqlException ex) when (ex.Number == 3819)
        {
            throw new ContractException(400, "HOSTEL_VALIDATION_ERROR", "A database validation constraint was violated.");
        }
        catch (MySqlException ex) when (ex.Number is 1205 or 1213)
        {
            throw new ContractException(409, "HOSTEL_RETRY", "Another hostel operation is updating this record. Please retry.");
        }
        catch (MySqlException ex) when (ex.Number is 1054 or 1146)
        {
            logger.LogError(ex, "Hostel schema missing or incompatible for college {CollegeId}", scope.CollegeId);
            throw new ContractException(503, "HOSTEL_SCHEMA_REQUIRED", "Hostel Management database tables have not been provisioned for this college. Run migration 20270101_HostelManagementModule.sql.");
        }
    }

    private async Task<T> WithTransactionAsync<T>(HostelScope scope, Func<MySqlConnection, MySqlTransaction, Task<T>> action, CancellationToken ct)
        => await WithConnectionAsync(scope, async db =>
        {
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
            try
            {
                var result = await action(db, tx);
                await tx.CommitAsync(ct);
                return result;
            }
            catch
            {
                await tx.RollbackAsync(ct);
                throw;
            }
        }, ct);

    private static (int Page, int PageSize, int Offset) NormalizePage(int page, int pageSize)
    {
        var p = page < 1 ? 1 : page;
        var ps = pageSize < 1 ? 50 : Math.Min(pageSize, 200);
        return (p, ps, (p - 1) * ps);
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string RequireInSet(string? value, string[] allowed, string fieldName)
    {
        var trimmed = value?.Trim() ?? string.Empty;
        var match = allowed.FirstOrDefault(x => string.Equals(x, trimmed, StringComparison.OrdinalIgnoreCase));
        return match ?? throw new ContractException(400, "HOSTEL_INVALID_VALUE", $"{fieldName} must be one of: {string.Join(", ", allowed)}.");
    }

    private static string NowTimeLabel()
    {
        var ist = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("India Standard Time"));
        return ist.ToString("hh:mm tt", CultureInfo.InvariantCulture);
    }

    private static IReadOnlyList<string> ParseFacilities(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return Array.Empty<string>();
        try
        {
            var items = JsonSerializer.Deserialize<List<string>>(json);
            return items?.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).ToArray()
                   ?? Array.Empty<string>();
        }
        catch
        {
            return json.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        }
    }

    private static string? SerializeFacilities(IReadOnlyList<string>? facilities)
    {
        if (facilities is null || facilities.Count == 0) return null;
        var cleaned = facilities.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        return cleaned.Length == 0 ? null : JsonSerializer.Serialize(cleaned);
    }

    private static async Task<string> NextCodeAsync(MySqlConnection db, MySqlTransaction? tx, string table, string codeColumn, string prefix, long collegeId, CancellationToken ct)
    {
        var count = await db.ExecuteScalarAsync<long>(new CommandDefinition(
            $"SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX({codeColumn}, '-', -1) AS UNSIGNED)), 0) FROM {table} WHERE college_id=@CollegeId",
            new { CollegeId = collegeId }, tx, cancellationToken: ct));
        return $"{prefix}-{(count + 1):D3}";
    }

    private static int BedCapacityForRoomType(string roomType) => roomType switch
    {
        "Single" => 1,
        "Double" => 2,
        "Triple" => 3,
        "Quad" => 4,
        _ => 2
    };

    private static async Task<long?> ResolveMatchingStudentIdAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long? suppliedStudentId, string rollNo, CancellationToken ct)
    {
        if (suppliedStudentId is > 0)
        {
            var exists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT student_id FROM students WHERE student_id=@StudentId AND college_id=@CollegeId AND deleted_at IS NULL LIMIT 1",
                new { StudentId = suppliedStudentId.Value, CollegeId = collegeId }, tx, cancellationToken: ct));
            if (!exists.HasValue)
                throw new ContractException(400, "HOSTEL_INVALID_STUDENT", "The selected student does not belong to this college.");
            return exists.Value;
        }

        return await db.ExecuteScalarAsync<long?>(new CommandDefinition(
            "SELECT student_id FROM students WHERE college_id=@CollegeId AND UPPER(TRIM(student_code))=UPPER(TRIM(@RollNo)) AND deleted_at IS NULL LIMIT 1",
            new { CollegeId = collegeId, RollNo = rollNo }, tx, cancellationToken: ct));
    }
}
