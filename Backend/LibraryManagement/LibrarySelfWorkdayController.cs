using System.Security.Claims;
using BTech.Helpers;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.LibraryManagement;

[ApiController]
[Authorize]
[Route("api/v1/library/me")]
public sealed class LibrarySelfWorkdayController : ControllerBase
{
    private readonly string _connectionString;
    private readonly ILogger<LibrarySelfWorkdayController> _logger;

    private const string PolicyFacultyScopeSql = @"
        p.college_id = f.college_id
        AND (fn_flp_employee_type(p.applicable_to) COLLATE utf8mb4_unicode_ci = 'Both'
             OR fn_flp_employee_type(p.applicable_to) COLLATE utf8mb4_unicode_ci =
                (" + FacultyLeaveEmployeeCategory.CaseSql + @") COLLATE utf8mb4_unicode_ci)
        AND (COALESCE(p.department_id, (SELECT pb.department_id FROM branches pb WHERE pb.branch_id = p.branch_id)) IS NULL
             OR COALESCE(p.department_id, (SELECT pb.department_id FROM branches pb WHERE pb.branch_id = p.branch_id)) = f.department_id)
        AND (p.branch_id IS NULL OR EXISTS(
            SELECT 1 FROM faculty_subject_allocations a
            LEFT JOIN academicyears ay ON ay.academic_year_id = a.academic_year_id
            WHERE a.faculty_id = f.faculty_id
              AND a.branch_id = p.branch_id
              AND a.status = 1
              AND a.deleted_at IS NULL
              AND (a.academic_year_id IS NULL OR fn_flp_academic_year_key(ay.academic_year_name) COLLATE utf8mb4_unicode_ci = fn_flp_academic_year_key(p.academic_year) COLLATE utf8mb4_unicode_ci)))";

    public LibrarySelfWorkdayController(IConfiguration configuration, ILogger<LibrarySelfWorkdayController> logger)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Database connection string 'DefaultConnection' is not configured.");
        _logger = logger;
    }

    private MySqlConnection Connection() => new(_connectionString);

    private long? CurrentUserId()
    {
        var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value
            ?? User.FindFirst("user_id")?.Value;
        return long.TryParse(raw, out var id) && id > 0 ? id : null;
    }

    private sealed class SelfFacultyProfile
    {
        public long FacultyId { get; set; }
        public long CollegeId { get; set; }
        public long? DepartmentId { get; set; }
        public string? EmployeeId { get; set; }
        public string? FullName { get; set; }
        public string? Designation { get; set; }
        public string? EmploymentType { get; set; }
        public string? DepartmentName { get; set; }
    }

    public sealed class SelfLeaveCreateRequest
    {
        public string PolicyId { get; set; } = "";
        public string LeaveTypeId { get; set; } = "";
        public DateTime FromDate { get; set; }
        public DateTime ToDate { get; set; }
        public string Reason { get; set; } = "";
    }

    private sealed class AttendanceRecordRow
    {
        public long Id { get; set; }
        public long FacultyId { get; set; }
        public string Date { get; set; } = "";
        public DateTime? CheckInAt { get; set; }
        public DateTime? CheckOutAt { get; set; }
        public int? WorkedMinutes { get; set; }
        public string? Status { get; set; }
        public string? Remarks { get; set; }
    }

    private sealed class ApprovedLeaveRow
    {
        public long Id { get; set; }
        public string? RequestId { get; set; }
        public string FromDate { get; set; } = "";
        public string ToDate { get; set; } = "";
        public decimal Days { get; set; }
        public string LeaveTypeId { get; set; } = "";
        public string? LeaveTypeName { get; set; }
        public string? LeaveTypeCode { get; set; }
        public bool IsFullDay { get; set; }
    }

    private static async Task<List<ApprovedLeaveRow>> ReadApprovedLeavesAsync(
        MySqlConnection connection,
        long facultyId,
        DateTime fromDate,
        DateTime toDate)
    {
        const string sql = @"
SELECT r.leave_request_id AS Id,
       r.request_code AS RequestId,
       DATE_FORMAT(r.from_date, '%Y-%m-%d') AS FromDate,
       DATE_FORMAT(r.to_date, '%Y-%m-%d') AS ToDate,
       r.days AS Days,
       r.leave_type_id AS LeaveTypeId,
       t.name AS LeaveTypeName,
       t.code AS LeaveTypeCode,
       CASE
           WHEN r.from_date <> r.to_date OR r.days >= 1 THEN TRUE
           ELSE FALSE
       END AS IsFullDay
FROM faculty_leave_requests r
LEFT JOIN faculty_leave_types t ON t.leave_type_id = r.leave_type_id
WHERE r.faculty_id = @facultyId
  AND r.status = 'Approved'
  AND r.from_date <= @toDate
  AND r.to_date >= @fromDate
ORDER BY r.from_date ASC, r.leave_request_id DESC;";
        return (await connection.QueryAsync<ApprovedLeaveRow>(sql, new
        {
            facultyId,
            fromDate = fromDate.Date,
            toDate = toDate.Date
        })).ToList();
    }

    private async Task<(SelfFacultyProfile? Profile, IActionResult? Error)> ResolveSelfFacultyAsync(
        MySqlConnection connection,
        long? requestedCollegeId)
    {
        var userId = CurrentUserId();
        if (userId is null)
            return (null, Unauthorized(new { success = false, message = "A valid user identifier is required in the token." }));

        long collegeId;
        try
        {
            collegeId = CollegeDataScope.Resolve(HttpContext, requestedCollegeId, required: true)!.Value;
        }
        catch (ContractException ex)
        {
            return (null, StatusCode(ex.StatusCode, new { success = false, message = ex.Message }));
        }

        const string sql = @"
SELECT f.faculty_id AS FacultyId,
       f.college_id AS CollegeId,
       f.department_id AS DepartmentId,
       f.faculty_code AS EmployeeId,
       f.faculty_name AS FullName,
       f.designation AS Designation,
       f.employment_type AS EmploymentType,
       d.department_name AS DepartmentName
FROM faculty f
LEFT JOIN employee_profiles ep
  ON ep.employee_profile_id = f.employee_profile_id
 AND ep.status = 1
 AND ep.deleted_at IS NULL
LEFT JOIN departments d ON d.department_id = f.department_id
WHERE f.college_id = @collegeId
  AND f.deleted_at IS NULL
  AND f.status = 1
  AND (
      f.user_id = @userId
      OR (f.user_id IS NULL AND ep.user_id = @userId)
  )
LIMIT 2;";

        var matches = (await connection.QueryAsync<SelfFacultyProfile>(sql, new { userId, collegeId })).ToList();
        if (matches.Count == 0)
        {
            const string inactiveCheckSql = @"
SELECT COUNT(1)
FROM faculty f
LEFT JOIN employee_profiles ep
  ON ep.employee_profile_id = f.employee_profile_id
 AND ep.deleted_at IS NULL
WHERE f.college_id = @collegeId
  AND f.deleted_at IS NULL
  AND f.status <> 1
  AND (
      f.user_id = @userId
      OR (f.user_id IS NULL AND ep.user_id = @userId)
  );";
            var hasInactiveProfile = await connection.ExecuteScalarAsync<int>(inactiveCheckSql, new { userId, collegeId }) > 0;
            var reason = hasInactiveProfile
                ? "Your staff profile in this college is currently inactive. Contact your college administrator."
                : "No active staff profile is mapped to your user account in this college. Contact your college administrator.";

            _logger.LogWarning("Librarian self profile lookup returned no active staff match. UserId={UserId}, CollegeId={CollegeId}, HasInactive={HasInactive}, TraceId={TraceId}",
                userId, collegeId, hasInactiveProfile, HttpContext.TraceIdentifier);
            return (null, StatusCode(403, new { success = false, message = reason }));
        }
        if (matches.Count > 1)
            return (null, Conflict(new { success = false, message = "Multiple active staff profiles found for your account in this college. Contact your college administrator." }));

        return (matches[0], null);
    }

    [HttpGet("attendance")]
    public async Task<IActionResult> GetMyAttendance(
        [FromQuery] long? collegeId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate)
    {
        var today = DateOnly.FromDateTime(DateTime.Now);
        var to = toDate ?? today;
        var from = fromDate ?? to.AddDays(-29);
        if (to < from)
            return BadRequest(new { success = false, message = "toDate must be on or after fromDate." });
        if (to.DayNumber - from.DayNumber > 366)
            return BadRequest(new { success = false, message = "Attendance history range cannot exceed 367 days." });

        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            const string sql = @"
SELECT attendance_id AS id,
       faculty_id AS facultyId,
       DATE_FORMAT(attendance_date, '%Y-%m-%d') AS date,
       check_in AS checkInAt,
       check_out AS checkOutAt,
       CASE
           WHEN check_in IS NOT NULL AND check_out IS NOT NULL AND check_out >= check_in
           THEN TIMESTAMPDIFF(MINUTE, check_in, check_out)
           ELSE NULL
       END AS workedMinutes,
       status,
       remarks
FROM faculty_attendance
WHERE faculty_id = @facultyId
  AND attendance_date BETWEEN @from AND @to
ORDER BY attendance_date DESC, attendance_id DESC;";

            var fromDt = from.ToDateTime(TimeOnly.MinValue);
            var toDt = to.ToDateTime(TimeOnly.MinValue);

            var records = (await connection.QueryAsync<AttendanceRecordRow>(sql, new
            {
                facultyId = profile!.FacultyId,
                from = fromDt,
                to = toDt
            })).ToList();

            var approvedLeaves = (await ReadApprovedLeavesAsync(connection, profile.FacultyId, fromDt, toDt))
                .Where(leave => leave.IsFullDay)
                .ToList();

            var todayKey = today.ToString("yyyy-MM-dd");
            var todayApprovedLeave = approvedLeaves.FirstOrDefault(leave =>
                string.CompareOrdinal(leave.FromDate, todayKey) <= 0 &&
                string.CompareOrdinal(leave.ToDate, todayKey) >= 0);

            var conflicts = new List<object>();
            foreach (var record in records)
            {
                if (record.CheckInAt is null) continue;
                var overlappingLeave = approvedLeaves.FirstOrDefault(leave =>
                    string.CompareOrdinal(leave.FromDate, record.Date) <= 0 &&
                    string.CompareOrdinal(leave.ToDate, record.Date) >= 0);
                if (overlappingLeave is null) continue;
                conflicts.Add(new
                {
                    date = record.Date,
                    attendanceId = record.Id,
                    checkInAt = record.CheckInAt,
                    checkOutAt = record.CheckOutAt,
                    leaveRequestId = overlappingLeave.Id,
                    requestId = overlappingLeave.RequestId,
                    leaveTypeName = overlappingLeave.LeaveTypeName ?? overlappingLeave.LeaveTypeCode ?? "Approved Leave",
                    fromDate = overlappingLeave.FromDate,
                    toDate = overlappingLeave.ToDate
                });
            }

            return Ok(new
            {
                success = true,
                message = "Librarian attendance retrieved successfully.",
                data = new
                {
                    today = todayKey,
                    profile = new
                    {
                        profile.FacultyId,
                        profile.CollegeId,
                        profile.EmployeeId,
                        profile.FullName,
                        profile.Designation,
                        profile.DepartmentName
                    },
                    records = records.Select(r => new
                    {
                        id = r.Id,
                        facultyId = r.FacultyId,
                        date = r.Date,
                        checkInAt = r.CheckInAt,
                        checkOutAt = r.CheckOutAt,
                        workedMinutes = r.WorkedMinutes,
                        status = r.Status,
                        remarks = r.Remarks
                    }),
                    approvedLeaves = approvedLeaves.Select(l => new
                    {
                        id = l.Id,
                        requestId = l.RequestId,
                        fromDate = l.FromDate,
                        toDate = l.ToDate,
                        days = l.Days,
                        leaveTypeId = l.LeaveTypeId,
                        leaveTypeName = l.LeaveTypeName,
                        leaveTypeCode = l.LeaveTypeCode,
                        isFullDay = l.IsFullDay
                    }),
                    todayApprovedLeave = todayApprovedLeave is null ? null : new
                    {
                        id = todayApprovedLeave.Id,
                        requestId = todayApprovedLeave.RequestId,
                        fromDate = todayApprovedLeave.FromDate,
                        toDate = todayApprovedLeave.ToDate,
                        days = todayApprovedLeave.Days,
                        leaveTypeId = todayApprovedLeave.LeaveTypeId,
                        leaveTypeName = todayApprovedLeave.LeaveTypeName,
                        leaveTypeCode = todayApprovedLeave.LeaveTypeCode,
                        isFullDay = todayApprovedLeave.IsFullDay
                    },
                    conflicts
                }
            });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to retrieve librarian attendance. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to retrieve attendance right now." });
        }
    }

    [HttpPost("attendance/check-in")]
    public async Task<IActionResult> CheckIn([FromQuery] long? collegeId)
    {
        var now = DateTime.Now;
        var today = now.Date;
        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            var userId = CurrentUserId()!.Value;
            var approvedLeaveToday = (await ReadApprovedLeavesAsync(connection, profile!.FacultyId, today, today))
                .FirstOrDefault(leave => leave.IsFullDay);
            if (approvedLeaveToday is not null)
            {
                var leaveLabel = approvedLeaveToday.LeaveTypeName ?? approvedLeaveToday.LeaveTypeCode ?? "Approved Leave";
                return Conflict(new
                {
                    success = false,
                    code = "CHECKIN_BLOCKED_BY_APPROVED_LEAVE",
                    message = $"Check-in is not allowed on an approved full-day leave date ({leaveLabel}, {approvedLeaveToday.FromDate} to {approvedLeaveToday.ToDate}). Cancel or adjust the approved leave before checking in."
                });
            }

            const string findSql = @"
SELECT attendance_id AS AttendanceId, check_in AS CheckIn
FROM faculty_attendance
WHERE faculty_id = @facultyId AND attendance_date = @today
LIMIT 1;";
            var existing = await connection.QueryFirstOrDefaultAsync(findSql, new { facultyId = profile.FacultyId, today });

            long attendanceId;
            if (existing is null)
            {
                const string insertSql = @"
INSERT INTO faculty_attendance (faculty_id, attendance_date, check_in, status, created_at, created_by)
VALUES (@facultyId, @today, @now, 'PRESENT', UTC_TIMESTAMP(), @userId);
SELECT LAST_INSERT_ID();";
                attendanceId = await connection.ExecuteScalarAsync<long>(insertSql, new { facultyId = profile.FacultyId, today, now, userId });
            }
            else if (existing.CheckIn is not null)
            {
                return Conflict(new { success = false, message = "You have already checked in today." });
            }
            else
            {
                attendanceId = (long)existing.AttendanceId;
                const string updateSql = @"
UPDATE faculty_attendance
SET check_in = @now,
    status = CASE WHEN status IS NULL OR status = '' THEN 'PRESENT' ELSE status END,
    updated_at = UTC_TIMESTAMP(),
    updated_by = @userId
WHERE attendance_id = @attendanceId AND check_in IS NULL;";
                var affected = await connection.ExecuteAsync(updateSql, new { attendanceId, now, userId });
                if (affected == 0)
                    return Conflict(new { success = false, message = "You have already checked in today." });
            }

            var record = await ReadAttendanceRow(connection, attendanceId);
            return Ok(new { success = true, message = "Check-in recorded successfully.", data = record });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to record librarian check-in. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to record check-in right now." });
        }
    }

    [HttpPost("attendance/check-out")]
    public async Task<IActionResult> CheckOut([FromQuery] long? collegeId)
    {
        var now = DateTime.Now;
        var today = now.Date;
        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            var userId = CurrentUserId()!.Value;
            const string findSql = @"
SELECT attendance_id AS AttendanceId, check_in AS CheckIn, check_out AS CheckOut
FROM faculty_attendance
WHERE faculty_id = @facultyId AND attendance_date = @today
LIMIT 1;";
            var existing = await connection.QueryFirstOrDefaultAsync(findSql, new { facultyId = profile!.FacultyId, today });
            if (existing is null || existing.CheckIn is null)
                return Conflict(new { success = false, message = "Please record check-in before checking out." });
            if (existing.CheckOut is not null)
                return Conflict(new { success = false, message = "You have already checked out today." });

            var attendanceId = (long)existing.AttendanceId;
            const string updateSql = @"
UPDATE faculty_attendance
SET check_out = @now,
    updated_at = UTC_TIMESTAMP(),
    updated_by = @userId
WHERE attendance_id = @attendanceId AND check_in IS NOT NULL AND check_out IS NULL;";
            var affected = await connection.ExecuteAsync(updateSql, new { attendanceId, now, userId });
            if (affected == 0)
                return Conflict(new { success = false, message = "You have already checked out today." });

            var record = await ReadAttendanceRow(connection, attendanceId);
            return Ok(new { success = true, message = "Check-out recorded successfully.", data = record });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to record librarian check-out. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to record check-out right now." });
        }
    }

    [HttpGet("leave-options")]
    public async Task<IActionResult> GetLeaveOptions([FromQuery] long? collegeId)
    {
        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            var sql = @"
SELECT p.policy_id AS policyId,
       p.name AS policyName,
       DATE_FORMAT(p.from_date, '%Y-%m-%d') AS policyFromDate,
       DATE_FORMAT(p.to_date, '%Y-%m-%d') AS policyToDate,
       t.leave_type_id AS leaveTypeId,
       t.name AS leaveTypeName,
       t.code AS leaveTypeCode,
       t.pay_category AS payCategory,
       e.entitlement AS entitlement,
       e.max_days AS maxDays,
       e.document_required AS documentRequired,
       COALESCE(SUM(CASE WHEN r.status = 'Approved' THEN r.days ELSE 0 END), 0) AS used,
       COALESCE(SUM(CASE WHEN r.status = 'Pending' THEN r.days ELSE 0 END), 0) AS pending
FROM faculty f
JOIN faculty_leave_policies p
  ON p.status = 'Active'
 AND p.from_date <= CURDATE()
 AND p.to_date >= CURDATE()
 AND " + PolicyFacultyScopeSql + @"
JOIN faculty_leave_policy_entitlements e ON e.policy_id = p.policy_id
JOIN faculty_leave_types t
  ON t.leave_type_id = e.leave_type_id
 AND t.status = 'Active'
 AND (t.college_id IS NULL OR t.college_id = f.college_id)
LEFT JOIN faculty_leave_requests r
  ON r.faculty_id = f.faculty_id
 AND r.policy_id = p.policy_id
 AND r.leave_type_id = t.leave_type_id
WHERE f.faculty_id = @facultyId
GROUP BY p.policy_id, p.name, p.from_date, p.to_date,
         t.leave_type_id, t.name, t.code, t.pay_category,
         e.entitlement, e.max_days, e.document_required
ORDER BY p.from_date DESC, t.name ASC;";

            var options = (await connection.QueryAsync(sql, new { facultyId = profile!.FacultyId })).ToList();
            return Ok(new
            {
                success = true,
                message = "Librarian leave options retrieved successfully.",
                data = options
            });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to retrieve librarian leave options. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to retrieve leave options right now." });
        }
    }

    [HttpGet("leaves")]
    public async Task<IActionResult> GetMyLeaves([FromQuery] long? collegeId)
    {
        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            const string sql = @"
SELECT r.leave_request_id AS id,
       r.request_code AS requestId,
       r.policy_id AS policyId,
       r.leave_type_id AS leaveTypeId,
       DATE_FORMAT(r.from_date, '%Y-%m-%d') AS `from`,
       DATE_FORMAT(r.to_date, '%Y-%m-%d') AS `to`,
       r.days,
       DATE_FORMAT(r.applied_on, '%Y-%m-%d') AS appliedOn,
       DATE_FORMAT(r.decision_date, '%Y-%m-%d') AS decisionDate,
       r.reason,
       r.rejection_reason AS rejectionReason,
       r.status,
       t.name AS leaveTypeName,
       t.code AS leaveTypeCode,
       p.name AS policyName
FROM faculty_leave_requests r
LEFT JOIN faculty_leave_types t ON t.leave_type_id = r.leave_type_id
LEFT JOIN faculty_leave_policies p ON p.policy_id = r.policy_id
WHERE r.faculty_id = @facultyId
ORDER BY r.leave_request_id DESC;";

            var rows = (await connection.QueryAsync(sql, new { facultyId = profile!.FacultyId })).ToList();
            return Ok(new { success = true, message = "Librarian leave requests retrieved successfully.", data = rows });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to retrieve librarian leave requests. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to retrieve leave requests right now." });
        }
    }

    [HttpPost("leaves")]
    public async Task<IActionResult> CreateMyLeave([FromQuery] long? collegeId, [FromBody] SelfLeaveCreateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.PolicyId) || string.IsNullOrWhiteSpace(request.LeaveTypeId))
            return BadRequest(new { success = false, message = "Leave policy and leave type are required." });

        var reason = request.Reason?.Trim() ?? "";
        if (reason.Length == 0)
            return BadRequest(new { success = false, message = "Reason is required." });
        if (reason.Length > 500)
            return BadRequest(new { success = false, message = "Reason cannot exceed 500 characters." });

        var fromDate = request.FromDate.Date;
        var toDate = request.ToDate.Date;
        if (toDate < fromDate)
            return BadRequest(new { success = false, message = "To date must be on or after from date." });
        if ((toDate - fromDate).TotalDays > 366)
            return BadRequest(new { success = false, message = "Leave requests cannot exceed 367 calendar days." });

        var days = CalculateLeaveDays(fromDate, toDate);
        if (days <= 0)
            return BadRequest(new { success = false, message = "The selected range contains no working leave days." });

        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            var userId = CurrentUserId()!.Value;

            var policyCheckSql = @"
SELECT e.entitlement AS entitlement,
       e.max_days AS maxDays,
       t.pay_category AS payCategory,
       COALESCE((SELECT SUM(x.days) FROM faculty_leave_requests x
                 WHERE x.faculty_id = @facultyId AND x.policy_id = p.policy_id AND x.leave_type_id = t.leave_type_id AND x.status = 'Approved'), 0) AS used,
       COALESCE((SELECT SUM(x.days) FROM faculty_leave_requests x
                 WHERE x.faculty_id = @facultyId AND x.policy_id = p.policy_id AND x.leave_type_id = t.leave_type_id AND x.status = 'Pending'), 0) AS pending
FROM faculty f
JOIN faculty_leave_policies p
  ON p.policy_id = @policyId
 AND p.status = 'Active'
 AND p.from_date <= @fromDate
 AND p.to_date >= @toDate
 AND " + PolicyFacultyScopeSql + @"
JOIN faculty_leave_policy_entitlements e
  ON e.policy_id = p.policy_id
 AND e.leave_type_id = @leaveTypeId
JOIN faculty_leave_types t
  ON t.leave_type_id = e.leave_type_id
 AND t.status = 'Active'
 AND (t.college_id IS NULL OR t.college_id = f.college_id)
WHERE f.faculty_id = @facultyId
LIMIT 1;";

            var policyRow = await connection.QueryFirstOrDefaultAsync<dynamic>(policyCheckSql, new
            {
                facultyId = profile!.FacultyId,
                policyId = request.PolicyId.Trim(),
                leaveTypeId = request.LeaveTypeId.Trim(),
                fromDate,
                toDate
            });

            if (policyRow is null)
                return BadRequest(new { success = false, message = "No active leave policy covers your staff profile, selected leave type, and full requested date range." });

            if (policyRow.maxDays is not null && days > Convert.ToDecimal(policyRow.maxDays))
                return BadRequest(new { success = false, message = $"Requested days ({days}) exceed the maximum per request ({policyRow.maxDays})." });

            if ((string)policyRow.payCategory != "Unpaid Leave" && policyRow.entitlement is not null)
            {
                var used = Convert.ToDecimal(policyRow.used);
                var pending = Convert.ToDecimal(policyRow.pending);
                var entitlement = Convert.ToDecimal(policyRow.entitlement);
                if (used + pending + days > entitlement)
                    return Conflict(new { success = false, message = $"Insufficient leave balance. Available: {Math.Max(0, entitlement - used - pending)} day(s)." });
            }

            const string overlapSql = @"
SELECT COUNT(*)
FROM faculty_leave_requests
WHERE faculty_id = @facultyId
  AND status IN ('Pending', 'Approved')
  AND from_date <= @toDate
  AND to_date >= @fromDate;";
            var overlaps = await connection.ExecuteScalarAsync<long>(overlapSql, new { facultyId = profile.FacultyId, fromDate, toDate });
            if (overlaps > 0)
                return Conflict(new { success = false, message = "You already have a Pending or Approved leave request overlapping these dates." });

            var code = $"FL-{fromDate.Year}-{DateTime.UtcNow:MMddHHmmssfff}";
            const string insertSql = @"
INSERT INTO faculty_leave_requests
    (request_code, faculty_id, policy_id, leave_type_id, from_date, to_date, days, applied_on, reason, status, created_at, created_by)
VALUES
    (@code, @facultyId, @policyId, @leaveTypeId, @fromDate, @toDate, @days, @appliedOn, @reason, 'Pending', UTC_TIMESTAMP(), @userId);
SELECT LAST_INSERT_ID();";

            var id = await connection.ExecuteScalarAsync<long>(insertSql, new
            {
                code,
                facultyId = profile.FacultyId,
                policyId = request.PolicyId.Trim(),
                leaveTypeId = request.LeaveTypeId.Trim(),
                fromDate,
                toDate,
                days,
                appliedOn = DateTime.Now.Date,
                reason,
                userId
            });

            try
            {
                await connection.ExecuteAsync(@"
INSERT INTO library_notifications (college_id, title, detail, notification_type, is_read, created_at, created_by)
VALUES (@collegeId, @title, @detail, 'LEAVE_SUBMITTED', 0, UTC_TIMESTAMP(), @userId);",
                    new
                    {
                        collegeId = profile.CollegeId,
                        title = "Librarian Leave Request Submitted",
                        detail = $"{profile.FullName ?? "Librarian"} ({profile.EmployeeId ?? profile.FacultyId.ToString()}) submitted leave request {code} for {days} day(s) ({fromDate:yyyy-MM-dd} to {toDate:yyyy-MM-dd}).",
                        userId
                    });
            }
            catch (MySqlException) { /* Notification table optional; do not fail leave submission */ }

            return Ok(new
            {
                success = true,
                message = "Leave request submitted successfully.",
                data = new { id, requestId = code, days, status = "Pending" }
            });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to submit librarian leave request. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to submit leave request right now." });
        }
    }

    [HttpPatch("leaves/{id:long}/cancel")]
    public async Task<IActionResult> CancelMyLeave(long id, [FromQuery] long? collegeId)
    {
        if (id <= 0)
            return BadRequest(new { success = false, message = "Invalid leave request ID." });

        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            var userId = CurrentUserId()!.Value;
            const string updateSql = @"
UPDATE faculty_leave_requests
SET status = 'Cancelled',
    decision_date = UTC_TIMESTAMP(),
    updated_at = UTC_TIMESTAMP(),
    updated_by = @userId
WHERE leave_request_id = @id
  AND faculty_id = @facultyId
  AND status = 'Pending';";

            var affected = await connection.ExecuteAsync(updateSql, new { id, facultyId = profile!.FacultyId, userId });
            if (affected == 0)
            {
                var status = await connection.ExecuteScalarAsync<string?>(
                    "SELECT status FROM faculty_leave_requests WHERE leave_request_id = @id AND faculty_id = @facultyId LIMIT 1;",
                    new { id, facultyId = profile.FacultyId });
                if (status is null)
                    return NotFound(new { success = false, message = "Leave request not found." });
                return Conflict(new { success = false, message = "Only Pending leave requests can be cancelled." });
            }

            return Ok(new { success = true, message = "Leave request cancelled successfully.", data = new { id, status = "Cancelled" } });
        }
        catch (MySqlException ex)
        {
            _logger.LogError(ex, "Failed to cancel librarian leave request. TraceId={TraceId}", HttpContext.TraceIdentifier);
            return StatusCode(500, new { success = false, message = "Unable to cancel leave request right now." });
        }
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> GetMyLeaveNotifications([FromQuery] long? collegeId)
    {
        try
        {
            await using var connection = Connection();
            await connection.OpenAsync();
            var (profile, error) = await ResolveSelfFacultyAsync(connection, collegeId);
            if (error is not null) return error;

            const string sql = @"
SELECT notification_id AS id,
       title,
       detail,
       notification_type AS notificationType,
       is_read AS isRead,
       created_at AS createdAt
FROM library_notifications
WHERE college_id = @collegeId
  AND notification_type IN ('LEAVE_APPROVED', 'LEAVE_REJECTED', 'LEAVE_SUBMITTED')
ORDER BY notification_id DESC
LIMIT 20;";

            var items = (await connection.QueryAsync(sql, new { collegeId = profile!.CollegeId })).ToList();
            return Ok(new { success = true, message = "Leave notifications retrieved successfully.", data = items });
        }
        catch (MySqlException)
        {
            return Ok(new { success = true, message = "No leave notifications available.", data = Array.Empty<object>() });
        }
    }

    private static async Task<object?> ReadAttendanceRow(MySqlConnection connection, long attendanceId)
    {
        const string sql = @"
SELECT attendance_id AS id,
       faculty_id AS facultyId,
       DATE_FORMAT(attendance_date, '%Y-%m-%d') AS date,
       check_in AS checkInAt,
       check_out AS checkOutAt,
       CASE
           WHEN check_in IS NOT NULL AND check_out IS NOT NULL AND check_out >= check_in
           THEN TIMESTAMPDIFF(MINUTE, check_in, check_out)
           ELSE NULL
       END AS workedMinutes,
       status,
       remarks
FROM faculty_attendance
WHERE attendance_id = @attendanceId
LIMIT 1;";
        return await connection.QueryFirstOrDefaultAsync(sql, new { attendanceId });
    }

    private static int CalculateLeaveDays(DateTime from, DateTime to)
    {
        var days = 0;
        for (var date = from.Date; date <= to.Date; date = date.AddDays(1))
        {
            if (date.DayOfWeek == DayOfWeek.Sunday) continue;
            var saturdayOfMonth = (date.Day - 1) / 7 + 1;
            if (date.DayOfWeek == DayOfWeek.Saturday && saturdayOfMonth is 2 or 4) continue;
            days++;
        }
        return days;
    }
}
