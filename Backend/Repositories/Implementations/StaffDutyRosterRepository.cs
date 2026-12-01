using BTech.DTOs.DutyRoster;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations
{
    public class StaffDutyRosterRepository : IStaffDutyRosterRepository
    {
        private readonly IConfiguration _configuration;
        private readonly ILogger<StaffDutyRosterRepository> _logger;

        public StaffDutyRosterRepository(
            IConfiguration configuration,
            ILogger<StaffDutyRosterRepository> logger)
        {
            _configuration = configuration;
            _logger = logger;
        }

        private MySqlConnection CreateConnection()
        {
            return new MySqlConnection(
                _configuration.GetConnectionString("DefaultConnection"));
        }

        public async Task<DutyRosterResponseDto> GetDailyRosterAsync(
            long collegeId,
            long userId,
            DutyRosterRequestDto request)
        {
            await using var connection = CreateConnection();
            await connection.OpenAsync();

            const string sql = @"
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
                  AND (@DepartmentId IS NULL
                       OR a.department_id = @DepartmentId)
                  AND (@ShiftId IS NULL
                       OR a.shift_id = @ShiftId)
                ORDER BY a.start_time;";

            var duties = (await connection.QueryAsync<DutyRosterItemDto>(
                sql,
                new
                {
                    CollegeId = collegeId,
                    UserId = userId,
                    DutyDate = request.Date.ToDateTime(TimeOnly.MinValue),
                    request.DepartmentId,
                    request.ShiftId
                })).ToList();

            var now = DateTime.Now.TimeOfDay;

            var response = new DutyRosterResponseDto
            {
                AssignedDuties = duties.Count,
                ScheduledHours = Math.Round(
                    duties.Sum(x =>
                        (decimal)(x.EndTime - x.StartTime).TotalHours), 2),
                DayStatus = duties.Count == 0
                    ? "No Duties"
                    : duties.Any(x => x.Status == "IN_PROGRESS")
                        ? "In Progress"
                        : "Scheduled",
                IsOnDuty = duties.Any(x =>
      x.Status == "IN_PROGRESS" ||
      (x.Status == "SCHEDULED" &&
       now >= x.StartTime &&
       now < x.EndTime)),

                Duties = duties
            };

            _logger.LogInformation(
                "Retrieved {Count} duties for user {UserId}",
                duties.Count, userId);

            return response;
        }
    }
}