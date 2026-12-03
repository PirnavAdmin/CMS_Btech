
using BTech.DTOs.StaffDashboard;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations
{
    public class StaffDashboardRepository : IStaffDashboardRepository
    {
        private readonly IConfiguration _configuration;
        private readonly ILogger<StaffDashboardRepository> _logger;

        public StaffDashboardRepository(
            IConfiguration configuration,
            ILogger<StaffDashboardRepository> logger)
        {
            _configuration = configuration;
            _logger = logger;
        }

        private MySqlConnection CreateConnection()
        {
            return new MySqlConnection(
                _configuration.GetConnectionString("DefaultConnection"));
        }

        public async Task<StaffDashboardResponseDto> GetDashboardAsync(
            long collegeId,
            long userId,
            DateOnly date)
        {
            await using var connection = CreateConnection();
            await connection.OpenAsync();

            const string profileSql = @"
                SELECT
                    u.full_name AS StaffName,
                    u.employee_user_id AS EmployeeId,
                    ep.designation AS Designation,
                    d.department_name AS DepartmentName
                FROM users u
                INNER JOIN employee_profiles ep
                    ON ep.user_id = u.user_id
                LEFT JOIN departments d
                    ON d.department_id = ep.department_id
                WHERE u.user_id = @UserId
                  AND u.college_id = @CollegeId
                  AND u.deleted_at IS NULL
                  AND ep.deleted_at IS NULL
                LIMIT 1;";

            var dashboard = await connection.QuerySingleOrDefaultAsync<
                StaffDashboardResponseDto>(
                profileSql,
                new { UserId = userId, CollegeId = collegeId });

            if (dashboard == null)
            {
                throw new InvalidOperationException(
                    "Staff profile was not found.");
            }

            const string dutiesSql = @"
                SELECT
                    a.duty_assignment_id AS DutyAssignmentId,
                    a.duty_title AS DutyTitle,
                    t.duty_type_name AS DutyTypeName,
                    s.shift_name AS ShiftName,
                    a.duty_date AS DutyDate,
                    a.start_time AS StartTime,
                    a.end_time AS EndTime,
                    a.location AS Location,
                    charge.full_name AS InChargeName,
                    a.status AS Status,
                    d.department_name AS DepartmentName
                FROM staff_duty_assignments a
                INNER JOIN employee_profiles ep
                    ON ep.employee_profile_id = a.employee_profile_id
                INNER JOIN users employee
                    ON employee.user_id = ep.user_id
                INNER JOIN departments d
                    ON d.department_id = a.department_id
                INNER JOIN staff_duty_types t
                    ON t.duty_type_id = a.duty_type_id
                LEFT JOIN staff_duty_shifts s
                    ON s.shift_id = a.shift_id
                LEFT JOIN users charge
                    ON charge.user_id = a.in_charge_user_id
                WHERE a.college_id = @CollegeId
                  AND employee.user_id = @UserId
                  AND a.duty_date = @DutyDate
                  AND a.deleted_at IS NULL
                ORDER BY a.start_time;";

            var duties = (await connection.QueryAsync<
                BTech.DTOs.DutyRoster.DutyRosterItemDto>(
                dutiesSql,
                new
                {
                    CollegeId = collegeId,
                    UserId = userId,
                    DutyDate = date.ToDateTime(TimeOnly.MinValue)
                })).ToList();

            var now = DateTime.Now.TimeOfDay;

            dashboard.AssignedDutiesToday = duties.Count;

            dashboard.ScheduledHoursToday = Math.Round(
                duties.Sum(x =>
                    (decimal)(x.EndTime - x.StartTime).TotalHours), 2);

            dashboard.IsOnDuty = duties.Any(x =>
                x.Status == "IN_PROGRESS" ||
                (x.Status == "SCHEDULED" &&
                 now >= x.StartTime &&
                 now < x.EndTime));

            dashboard.TodaysDuties = duties;

            _logger.LogInformation(
                "Retrieved dashboard for staff user {UserId}",
                userId);

            return dashboard;
        }
    }
}
