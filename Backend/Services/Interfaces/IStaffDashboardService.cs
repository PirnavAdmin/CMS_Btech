using BTech.DTOs.StaffDashboard;

namespace BTech.Services.Interfaces
{
    public interface IStaffDashboardService
    {
        Task<StaffDashboardResponseDto> GetDashboardAsync(
            long collegeId,
            long userId,
            DateOnly date);
    }
}