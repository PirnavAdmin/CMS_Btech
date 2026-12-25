using BTech.DTOs.Hod;

namespace BTech.Repositories.Interfaces;

public interface IHodRepository
{
    Task<IReadOnlyList<dynamic>> ListReportsAsync(long collegeId, long departmentId);
    Task<long> CreateReportAsync(long collegeId, long actorId, HodReportCreateDto request);
    Task<IReadOnlyList<dynamic>> ListRequestsAsync(long collegeId, long departmentId);
    Task<long> CreateRequestAsync(long collegeId, long actorId, HodFacultyRequestCreateDto request);
    Task ReviewRequestAsync(long collegeId, long actorId, long requestId, HodReviewDto request);
}
