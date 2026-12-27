using BTech.DTOs.Hod;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services;

public sealed class HodService(IHodRepository repository) : IHodService
{
    public Task<IReadOnlyList<dynamic>> ListReportsAsync(long c, long d) => repository.ListReportsAsync(c, d);
    public Task<long> CreateReportAsync(long c, long a, HodReportCreateDto r) => repository.CreateReportAsync(c, a, r);
    public Task<IReadOnlyList<dynamic>> ListRequestsAsync(long c, long d) => repository.ListRequestsAsync(c, d);
    public Task<long> CreateRequestAsync(long c, long a, HodFacultyRequestCreateDto r) => repository.CreateRequestAsync(c, a, r);
    public Task ReviewRequestAsync(long c, long a, long id, HodReviewDto r) => repository.ReviewRequestAsync(c, a, id, r);
}
