using BTech.DTOs.StaffDashboard;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services
{
    public class StaffDashboardService : IStaffDashboardService
    {
        private readonly IStaffDashboardRepository _repository;

        public StaffDashboardService(
            IStaffDashboardRepository repository)
        {
            _repository = repository;
        }

        public async Task<StaffDashboardResponseDto> GetDashboardAsync(
            long collegeId,
            long userId,
            DateOnly date)
        {
            if (date == default)
            {
                throw new ArgumentException(
                    "A valid dashboard date is required.");
            }

            return await _repository.GetDashboardAsync(
                collegeId, userId, date);
        }
    }
}