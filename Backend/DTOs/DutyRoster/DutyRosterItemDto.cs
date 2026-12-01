namespace BTech.DTOs.DutyRoster
{
    public class DutyRosterItemDto
    {
        public long DutyAssignmentId { get; set; }
        public string DutyTitle { get; set; } = string.Empty;
        public string DutyTypeName { get; set; } = string.Empty;
        public string? ShiftName { get; set; }

        public DateTime DutyDate { get; set; }
        public TimeSpan StartTime { get; set; }
        public TimeSpan EndTime { get; set; }
        public string? Location { get; set; }
        public string? InChargeName { get; set; }
        public string Status { get; set; } = string.Empty;
        public string DepartmentName { get; set; } = string.Empty;
    }
}