using System.Data.Common;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.FacultyManagement;

public partial class FacultyAttendanceController
{
    private static DateTime CollegeAttendanceNow => DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330)).DateTime;

    [HttpGet("self")]
    public async Task<IActionResult> GetSelfAttendance([FromQuery] DateTime? month, CancellationToken ct)
    {
        var today = CollegeAttendanceNow.Date;
        var requested = month ?? today;
        if (requested.Year is < 1900 or > 9998)
            return BadRequest(new { success = false, message = "Choose a valid attendance month." });
        var first = new DateTime(requested.Year, requested.Month, 1);
        var end = first.AddMonths(1);
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var userId = CollegeDataScope.Actor(HttpContext);
        await using var db = Connection();
        await db.OpenAsync(ct);
        var employee = await FindAttendanceEmployee(db, collegeId, userId, null, ct);
        if (employee == null) return SelfAttendanceLinkError();

        var records = await db.QueryAsync(new CommandDefinition("""
            SELECT attendance_id AS attendanceId, faculty_id AS facultyId, attendance_date AS attendanceDate,
                   status, check_in AS checkIn, check_out AS checkOut, remarks
            FROM faculty_attendance
            WHERE faculty_id=@FacultyId AND ((attendance_date>=@first AND attendance_date<@end) OR attendance_date=@today)
            ORDER BY attendance_date DESC, attendance_id DESC
            """, new { employee.FacultyId, first, end, today }, cancellationToken: ct));
        return Ok(new { success = true, data = new { employee, today, canPunchToday = CanPunchOn(today, employee.JoiningDate), records } });
    }

    [HttpPost("self/check-in")]
    public Task<IActionResult> SelfCheckIn(CancellationToken ct) => SaveSelfPunch(true, ct);

    [HttpPut("self/check-out")]
    public Task<IActionResult> SelfCheckOut(CancellationToken ct) => SaveSelfPunch(false, ct);

    private async Task<IActionResult> SaveSelfPunch(bool checkIn, CancellationToken ct)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
        var userId = CollegeDataScope.Actor(HttpContext);
        await using var db = Connection();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        var employee = await FindAttendanceEmployee(db, collegeId, userId, tx, ct);
        if (employee == null) return SelfAttendanceLinkError();

        var now = CollegeAttendanceNow;
        var today = now.Date;
        if (!CanPunchOn(today, employee.JoiningDate))
            return Conflict(new { success = false, message = "Attendance punches are unavailable today. Verify your joining date and workday with your administrator." });

        var args = new { employee.FacultyId, today, now, userId };
        var row = await db.QuerySingleOrDefaultAsync<SelfPunchRow>(new CommandDefinition("""
            SELECT attendance_id AS Id, check_in AS CheckIn, check_out AS CheckOut, status
            FROM faculty_attendance
            WHERE faculty_id=@FacultyId AND attendance_date=@today
            ORDER BY attendance_id DESC LIMIT 1 FOR UPDATE
            """, args, tx, cancellationToken: ct));

        if (checkIn && row?.CheckIn == null)
        {
            var blocked = await CheckApprovedLeaveAsync(db, employee.FacultyId, today, tx, ct);
            if (blocked != null) return blocked;
        }

        if (checkIn && row == null)
        {
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO faculty_attendance (faculty_id, attendance_date, status, check_in, created_at, created_by)
                VALUES (@FacultyId, @today, 'PRESENT', @now, UTC_TIMESTAMP(), @userId)
                """, args, tx, cancellationToken: ct));
        }
        else if (checkIn && row?.CheckIn == null)
        {
            var status = row!.Status?.Trim().ToUpperInvariant();
            if (status is not (null or "" or "PRESENT" or "P" or "LATE" or "L" or "HALF_DAY" or "HD" or "NOT_MARKED" or "PENDING"))
                return Conflict(new { success = false, message = "An attendance status is already recorded for today. Contact your administrator to change it." });
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE faculty_attendance SET check_in=@now, status=@status,
                    updated_at=UTC_TIMESTAMP(), updated_by=@userId WHERE attendance_id=@Id
                """, new { row.Id, now, userId, status = status is "LATE" or "L" or "HALF_DAY" or "HD" ? row.Status : "PRESENT" },
                tx, cancellationToken: ct));
        }
        else if (!checkIn)
        {
            if (row?.CheckIn == null)
                return Conflict(new { success = false, message = "Complete check-in before checking out." });
            if (row.CheckOut == null)
                await db.ExecuteAsync(new CommandDefinition("""
                    UPDATE faculty_attendance SET check_out=@now, updated_at=UTC_TIMESTAMP(), updated_by=@userId
                    WHERE attendance_id=@Id
                    """, new { row.Id, now, userId }, tx, cancellationToken: ct));
        }

        await tx.CommitAsync(ct);
        return Ok(new { success = true });
    }

    private static async Task<AttendanceEmployee?> FindAttendanceEmployee(
        DbConnection db, long collegeId, long userId, DbTransaction? tx, CancellationToken ct)
    {
        const string sql = """
            SELECT f.faculty_id AS FacultyId, f.faculty_code AS EmployeeId, f.faculty_name AS Name,
                   f.date_of_joining AS JoiningDate, d.department_name AS Department
            FROM faculty f
            LEFT JOIN employee_profiles ep ON ep.employee_profile_id=f.employee_profile_id
            LEFT JOIN departments d ON d.department_id=f.department_id
            WHERE f.college_id=@collegeId AND f.status=1 AND f.deleted_at IS NULL
              AND COALESCE(ep.user_id,f.user_id)=@userId
              AND (ep.employee_profile_id IS NULL OR (ep.status=1 AND ep.deleted_at IS NULL))
            ORDER BY f.faculty_id LIMIT 2
            """;
        var rows = (await db.QueryAsync<AttendanceEmployee>(new CommandDefinition(
            tx == null ? sql : sql + " FOR UPDATE", new { collegeId, userId }, tx, cancellationToken: ct))).AsList();
        return rows.Count == 1 ? rows[0] : null;
    }

    private static bool CanPunchOn(DateTime date, DateTime? joiningDate) =>
        joiningDate.HasValue && joiningDate.Value.Date <= date && date.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday);

    private IActionResult SelfAttendanceLinkError() => Conflict(new
    {
        success = false, message = "This account must be linked to one active employee record in this college. Ask your administrator to verify the employee linked to your login."
    });

    private sealed class AttendanceEmployee
    {
        public long FacultyId { get; set; }
        public string EmployeeId { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public DateTime? JoiningDate { get; set; }
        public string? Department { get; set; }
    }

    private sealed class SelfPunchRow
    {
        public long Id { get; set; }
        public DateTime? CheckIn { get; set; }
        public DateTime? CheckOut { get; set; }
        public string? Status { get; set; }
    }
}
