using BTech.DTOs.StaffDashboard;

namespace BTech.Repositories.Interfaces
{
	public interface IStaffDashboardRepository
	{
		Task<StaffDashboardResponseDto> GetDashboardAsync(
			long collegeId,
			long userId,
			DateOnly date);
	}
}