namespace BTech.DTOs.DutyRoster
{
    public class DutyRosterRequestDto
    {
        public DateOnly Date { get; set; }
        public long? DepartmentId { get; set; }
        public long? ShiftId { get; set; }
    }
}