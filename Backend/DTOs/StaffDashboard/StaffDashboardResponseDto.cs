using BTech.DTOs.DutyRoster;

namespace BTech.DTOs.StaffDashboard
{
    public class StaffDashboardResponseDto
    {
        // Staff information
        public string StaffName { get; set; } = string.Empty;
        public string EmployeeId { get; set; } = string.Empty;
        public string Designation { get; set; } = string.Empty;
        public string DepartmentName { get; set; } = string.Empty;

        // Today's duty summary
        public int AssignedDutiesToday { get; set; }
        public decimal ScheduledHoursToday { get; set; }
        public bool IsOnDuty { get; set; }

        // Today's assigned duties
        public List<DutyRosterItemDto> TodaysDuties { get; set; } = new();
    }
}