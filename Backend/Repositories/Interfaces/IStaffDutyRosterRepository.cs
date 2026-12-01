using BTech.DTOs.DutyRoster;

namespace BTech.Repositories.Interfaces
{
    public interface IStaffDutyRosterRepository
    {
        Task<DutyRosterResponseDto> GetDailyRosterAsync(
            long collegeId,
            long userId,
            DutyRosterRequestDto request);
    }
}