using System.Data.Common;
using System.Globalization;
using BTech.Services;
using Dapper;

namespace BTech.Controllers.V1.FacultyManagement;

internal static class EmployeeLocalTime
{
    // Attendance DATETIME values are local wall times. Audit timestamps remain UTC.
    internal static async Task<DateTime> Now(HttpContext context, DbConnection db, long collegeId,
        DbTransaction? transaction = null)
    {
        var zone = (await db.QuerySingleOrDefaultAsync<string>(new CommandDefinition(
            "SELECT timezone FROM colleges WHERE college_id=@collegeId",
            new { collegeId }, transaction, cancellationToken: context.RequestAborted)))?.Trim();
        var utc = context.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
        if (zone is {Length:6} && zone[0] is '+' or '-' &&
            TimeSpan.TryParseExact(zone[1..], @"hh\:mm", CultureInfo.InvariantCulture, out var offset) &&
            offset <= TimeSpan.FromHours(14))
            return utc.ToOffset(zone[0]=='-' ? -offset : offset).DateTime;

        if (!string.IsNullOrEmpty(zone) && TimeZoneInfo.TryFindSystemTimeZoneById(zone, out var timeZone))
            return TimeZoneInfo.ConvertTime(utc, timeZone).DateTime;

        throw new ContractException(409, "COLLEGE_TIMEZONE", "Ask your administrator to verify the college time zone.");
    }
}
