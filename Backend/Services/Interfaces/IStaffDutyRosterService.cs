using BTech.DTOs.DutyRoster;

namespace BTech.Services.Interfaces
{
    public interface IStaffDutyRosterService
    {
        Task<DutyRosterResponseDto> GetDailyRosterAsync(
            long collegeId,
            long userId,
            DutyRosterRequestDto request);
    }
}