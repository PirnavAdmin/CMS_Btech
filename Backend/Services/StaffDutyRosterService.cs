using BTech.DTOs.DutyRoster;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services
{
    public class StaffDutyRosterService : IStaffDutyRosterService
    {
        private readonly IStaffDutyRosterRepository _repository;

        public StaffDutyRosterService(
            IStaffDutyRosterRepository repository)
        {
            _repository = repository;
        }

        public async Task<DutyRosterResponseDto> GetDailyRosterAsync(
            long collegeId,
            long userId,
            DutyRosterRequestDto request)
        {
            if (request.Date == default)
                throw new ArgumentException("A valid roster date is required.");

            return await _repository.GetDailyRosterAsync(
                collegeId, userId, request);
        }
    }
}