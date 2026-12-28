using BTech.DTOs.Hod;

namespace BTech.Services.Interfaces;

public interface IHodService
{
    Task<IReadOnlyList<HodDepartmentDto>> MyDepartmentsAsync(CancellationToken ct);
    Task<IReadOnlyList<long>> BranchesAsync(long? departmentId, long? facultyId, CancellationToken ct);
    Task ValidateTimetableAssignmentAsync(long timetableId, long sectionId, long facultyId, CancellationToken ct);
    Task<IReadOnlyList<dynamic>> ListAsync(HodList list,HodListQuery q,CancellationToken ct);
    Task<HodDashboardDto> DashboardAsync(HodListQuery q,CancellationToken ct);
    Task<long> CreateReportAsync(HodReportCreateDto r,CancellationToken ct);
    Task<long> CreateRequestAsync(HodFacultyRequestCreateDto r,CancellationToken ct);
    Task<long> AdviseAsync(HodAdvisingInput r,CancellationToken ct);
    Task ChangeAsync(HodChange change,CancellationToken ct);
}
