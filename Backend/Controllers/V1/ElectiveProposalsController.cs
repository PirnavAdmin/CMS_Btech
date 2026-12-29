using BTech.DTOs.Electives;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController,Authorize,Route("api/v1/elective-proposals")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class ElectiveProposalsController(IElectiveProposalService service) : ControllerBase
{
    private const string Staff="HOD,COLLEGE_ADMIN";
    private const string Mine="/api/v1/student-portal/elective-preferences";

    private async Task<IActionResult> Send(Task<object> operation,int status=200)
        => StatusCode(status,new { success=true,data=await operation });

    [Authorize(Roles="HOD"),HttpGet("catalog")]
    public Task<IActionResult> Catalog(CancellationToken ct) => Send(service.CatalogAsync(ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpGet("records")]
    public Task<IActionResult> Records([FromQuery] ProposalPage page,CancellationToken ct)
        => Send(service.RecordsAsync(page,ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpGet("students/{studentId:long:min(1)}")]
    public Task<IActionResult> Student(long studentId,[FromQuery] ProposalPage page,CancellationToken ct)
        => Send(service.StudentAsync(studentId,page,ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpGet("summary")]
    public Task<IActionResult> Summary([FromQuery] ProposalPage page,CancellationToken ct)
        => Send(service.SummaryAsync(page,ct));

    [Authorize(Roles=Staff),HttpGet]
    public Task<IActionResult> List([FromQuery] ProposalPage page,CancellationToken ct)
        => Send(service.ListAsync(page,false,ct));

    [Authorize(Roles=Staff),HttpGet("{id:long:min(1)}")]
    public Task<IActionResult> Details(long id,CancellationToken ct)
        => Send(service.DetailsAsync(id,false,ct));

    [Authorize(Roles="HOD"),HttpPost]
    public Task<IActionResult> Create(ProposalDraft draft,CancellationToken ct)
        => Send(service.SaveAsync(null,draft,ct),201);

    [Authorize(Roles="HOD"),HttpPut("{id:long:min(1)}")]
    public Task<IActionResult> Edit(long id,ProposalDraft draft,CancellationToken ct)
        => Send(service.SaveAsync(id,draft,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/submit")]
    public Task<IActionResult> Submit(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Submit,input,ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpPatch("{id:long:min(1)}/approve")]
    public Task<IActionResult> Approve(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Approve,input,ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpPatch("{id:long:min(1)}/return")]
    public Task<IActionResult> Return(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Return,input,ct));

    [Authorize(Roles="COLLEGE_ADMIN"),HttpPatch("{id:long:min(1)}/reject")]
    public Task<IActionResult> Reject(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Reject,input,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/publish")]
    public Task<IActionResult> Publish(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Publish,input,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/reschedule")]
    public Task<IActionResult> Reschedule(long id,ProposalSchedule input,CancellationToken ct)
        => Send(service.RescheduleAsync(id,input,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/recalculate")]
    public Task<IActionResult> Recalculate(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Recalculate,input,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/allocate")]
    public Task<IActionResult> Allocate(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Allocate,input,ct));

    [Authorize(Roles="HOD"),HttpPatch("{id:long:min(1)}/finalize")]
    public Task<IActionResult> Finalize(long id,ProposalStep input,CancellationToken ct)
        => Send(service.MoveAsync(id,ProposalAction.Finalize,input,ct));

    [Authorize(Roles=Staff),HttpGet("{id:long:min(1)}/monitor")]
    public Task<IActionResult> Monitor(long id,[FromQuery] ProposalPage page,[FromQuery] bool waitlistOnly,CancellationToken ct)
        => Send(service.MonitorAsync(id,page,waitlistOnly,ct));

    [Authorize(Roles="STUDENT"),HttpGet(Mine)]
    public Task<IActionResult> MineList([FromQuery] ProposalPage page,CancellationToken ct)
        => Send(service.ListAsync(page,true,ct));

    [Authorize(Roles="STUDENT"),HttpGet(Mine+"/{id:long:min(1)}")]
    public Task<IActionResult> MineDetails(long id,CancellationToken ct)
        => Send(service.DetailsAsync(id,true,ct));

    [Authorize(Roles="STUDENT"),HttpPut(Mine+"/{id:long:min(1)}")]
    public Task<IActionResult> Preferences(long id,PreferenceInput input,CancellationToken ct)
        => Send(service.PreferencesAsync(id,input,ct));
}
