using BTech.DTOs.Hod;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services;

public sealed class HodService(IHodRepository repository,IHttpContextAccessor accessor) : IHodService
{
    private HodActor Actor(string role="HOD")
    {
        var http=accessor.HttpContext!;
        if (!CollegeDataScope.HasRole(http,role) || CollegeDataScope.HasRole(http,"STUDENT") ||
            CollegeDataScope.IsSuper(http) || (role!="COLLEGE_ADMIN" && CollegeDataScope.HasRole(http,"COLLEGE_ADMIN")))
            throw new ContractException(403,"HOD_ROLE","This action is not available for your role.");
        return new HodActor(CollegeDataScope.Resolve(http)!.Value,CollegeDataScope.Actor(http));
    }

    public Task<IReadOnlyList<long>> BranchesAsync(long? departmentId, long? facultyId, CancellationToken ct)
        => repository.BranchesAsync(Actor(),departmentId,facultyId,ct);

    public Task<IReadOnlyList<HodDepartmentDto>> MyDepartmentsAsync(CancellationToken ct)
        => repository.MyDepartmentsAsync(Actor(),ct);

    public Task ValidateTimetableAssignmentAsync(long timetableId, long sectionId, long facultyId, CancellationToken ct)
    {
        if (timetableId <= 0 || sectionId <= 0 || facultyId <= 0)
            throw new ContractException(400,"HOD_TIMETABLE","Timetable, section and faculty are required.");
        return repository.ValidateTimetableAssignmentAsync(Actor(),timetableId,sectionId,facultyId,ct);
    }

    public Task<IReadOnlyList<dynamic>> ListAsync(HodList list,HodListQuery q,CancellationToken ct)
    {
        if(q.AcademicYearId==null && list is not (HodList.Reports or HodList.AdminReports or HodList.Requests or HodList.Inbox))
            throw new ContractException(400,"HOD_YEAR","Select an academic year.");
        if(q.From>q.To) throw new ContractException(400,"HOD_PERIOD","Invalid date range.");
        var actor=Actor(list switch { HodList.AdminReports=>"COLLEGE_ADMIN",HodList.Inbox=>"FACULTY",_=>"HOD" });
        return repository.ListAsync(actor,list,q,ct);
    }

    public Task<HodDashboardDto> DashboardAsync(HodListQuery q,CancellationToken ct)
        => repository.DashboardAsync(Actor(),q,ct);

    public Task<long> CreateReportAsync(HodReportCreateDto r,CancellationToken ct)
        => repository.CreateReportAsync(Actor(),r,ct);

    public Task<long> CreateRequestAsync(HodFacultyRequestCreateDto r,CancellationToken ct)
    {
        if(r.Category!="General" && r.AcademicYearId==null)
            throw new ContractException(400,"HOD_YEAR","Select an academic year for academic reviews.");
        return repository.CreateRequestAsync(Actor(),r,ct);
    }

    public Task<long> AdviseAsync(HodAdvisingInput r,CancellationToken ct)
        => repository.AdviseAsync(Actor(),r,ct);

    public Task ChangeAsync(HodChange change,CancellationToken ct)
    {
        var actor=Actor(change.Action switch { HodAction.Reply=>"COLLEGE_ADMIN",HodAction.Respond=>"FACULTY",_=>"HOD" });
        var status=change.Status.Trim().ToUpperInvariant();
        if(change.Action==HodAction.Review && status is not ("APPROVED" or "REVIEWED" or "RETURNED"))
            throw new ContractException(400,"HOD_STATUS","Invalid review status.");
        return repository.ChangeAsync(actor,change with { Status=status,Message=change.Message.Trim() },ct);
    }
}
