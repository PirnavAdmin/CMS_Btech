namespace BTech.DTOs.DutyRoster
{
    public class DutyRosterResponseDto
    {
        public int AssignedDuties { get; set; }
        public decimal ScheduledHours { get; set; }
        public string DayStatus { get; set; } = "No Duties";
        public bool IsOnDuty { get; set; }

        public List<DutyRosterItemDto> Duties { get; set; } = new();
    }
}