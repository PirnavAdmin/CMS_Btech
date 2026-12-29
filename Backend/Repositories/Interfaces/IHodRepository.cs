using BTech.DTOs.Hod;

namespace BTech.Repositories.Interfaces;

public interface IHodRepository
{
    Task<IReadOnlyList<HodDepartmentDto>> MyDepartmentsAsync(HodActor actor, CancellationToken ct);
    Task<IReadOnlyList<long>> BranchesAsync(HodActor actor, long? departmentId, long? facultyId, CancellationToken ct);
    Task ValidateTimetableAssignmentAsync(HodActor actor, long timetableId, long sectionId, long facultyId, CancellationToken ct);
    Task<IReadOnlyList<dynamic>> ListAsync(HodActor actor,HodList list,HodListQuery q,CancellationToken ct);
    Task<HodDashboardDto> DashboardAsync(HodActor actor,HodListQuery q,CancellationToken ct);
    Task<long> CreateReportAsync(HodActor actor,HodReportCreateDto r,CancellationToken ct);
    Task<long> CreateRequestAsync(HodActor actor,HodFacultyRequestCreateDto r,CancellationToken ct);
    Task<long> AdviseAsync(HodActor actor,HodAdvisingInput r,CancellationToken ct);
    Task ChangeAsync(HodActor actor,HodChange change,CancellationToken ct);
}
