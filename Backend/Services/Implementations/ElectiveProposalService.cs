using BTech.DTOs.Electives;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;

namespace BTech.Services;

public sealed class ElectiveProposalService(IElectiveProposalRepository repository,IHttpContextAccessor accessor)
    : IElectiveProposalService
{
    private ProposalActor Actor(bool student=false,ProposalRole? required=null)
    {
        var http=accessor.HttpContext!;
        bool Has(string role)=>CollegeDataScope.HasRole(http,role);
        ProposalRole? role=Has("STUDENT") ? ProposalRole.Student : Has("COLLEGE_ADMIN") ? ProposalRole.Admin :
            Has("HOD") ? ProposalRole.Head : null;
        if (role==null || CollegeDataScope.IsSuper(http) || student!=(role==ProposalRole.Student)
            || (required!=null && role!=required))
            throw new ContractException(403,"ELECTIVE_ROLE","Elective action unavailable for this role.");
        return new(CollegeDataScope.Resolve(http)!.Value,CollegeDataScope.Actor(http),role.Value);
    }

    public Task<object> CatalogAsync(CancellationToken ct)
        => repository.CatalogAsync(Actor(required:ProposalRole.Head),ct);

    public Task<object> RecordsAsync(ProposalPage page,CancellationToken ct)
        => repository.RecordsAsync(Actor(required:ProposalRole.Admin),page,ct);

    public Task<object> StudentAsync(long studentId,ProposalPage page,CancellationToken ct)
        => repository.StudentAsync(Actor(required:ProposalRole.Admin),studentId,page,ct);

    public Task<object> SummaryAsync(ProposalPage page,CancellationToken ct)
        => repository.SummaryAsync(Actor(required:ProposalRole.Admin),page,ct);

    public Task<object> ListAsync(ProposalPage page,bool student,CancellationToken ct)
        => repository.ListAsync(Actor(student),page,ct);

    public Task<object> DetailsAsync(long id,bool student,CancellationToken ct)
        => repository.DetailsAsync(Actor(student),id,ct);

    public Task<object> MonitorAsync(long id,ProposalPage page,bool waitlistOnly,CancellationToken ct)
        => repository.MonitorAsync(Actor(),id,page,waitlistOnly,ct);

    public Task<object> SaveAsync(long? id,ProposalDraft draft,CancellationToken ct)
    {
        if (draft.Options.Any(x=>x==null) || draft.Options.Select(x=>x.SubjectId).Distinct().Count()!=draft.Options.Length
            || draft.OpensAt>=draft.ClosesAt || draft.ClosesAt<=DateTimeOffset.UtcNow || (id!=null && draft.Revision<1))
            throw new ContractException(400,"ELECTIVE_DRAFT","Check unique subjects, revision and selection dates.");
        var expected=(draft.Options[0].Sections??[]).Select(x=>x?.SectionId).ToHashSet();
        foreach(var option in draft.Options)
        {
            var sections=option.Sections??[];
            if(sections.Length!=expected.Count || sections.Any(x=>x==null || !expected.Contains(x.SectionId))
                || sections.Select(x=>x.SectionId).Distinct().Count()!=sections.Length
                || (sections.Length>0 && sections.Sum(x=>x.Capacity)!=option.Capacity))
                throw new ContractException(400,"ELECTIVE_SECTIONS","Use the same unique sections for all subjects and match each subject capacity.");
        }
        return repository.SaveAsync(Actor(required:ProposalRole.Head),id,draft,ct);
    }

    public Task<object> RescheduleAsync(long id,ProposalSchedule input,CancellationToken ct)
    {
        if(input.OpensAt>=input.ClosesAt || input.ClosesAt<=DateTimeOffset.UtcNow)
            throw new ContractException(400,"ELECTIVE_DATES","Choose a valid window ending in the future.");
        return repository.RescheduleAsync(Actor(required:ProposalRole.Head),id,input,ct);
    }

    public Task<object> MoveAsync(long id,ProposalAction action,ProposalStep input,CancellationToken ct)
    {
        var admin=action is ProposalAction.Approve or ProposalAction.Return or ProposalAction.Reject;
        if(action is ProposalAction.Reject or ProposalAction.Return && string.IsNullOrWhiteSpace(input.Note))
            throw new ContractException(400,"ELECTIVE_REASON","Supply a reason for the decision.");
        return repository.MoveAsync(Actor(required:admin?ProposalRole.Admin:ProposalRole.Head),id,action,input,ct);
    }

    public Task<object> PreferencesAsync(long id,PreferenceInput input,CancellationToken ct)
    {
        if(input.SubjectIds.Any(x=>x<=0) || input.SubjectIds.Distinct().Count()!=input.SubjectIds.Length)
            throw new ContractException(400,"ELECTIVE_RANKS","Choose distinct subjects in preference order.");
        return repository.PreferencesAsync(Actor(true),id,input,ct);
    }

    // Ballots arrive in submission order, with student ID breaking exact timestamp ties.
    internal static List<Seat> Allocate(IReadOnlyList<Ballot> ballots,Dictionary<long,int> remaining)
    {
        var seats=new Dictionary<long,long>();
        for(var rank=0;rank<remaining.Count;rank++)
        {
            foreach(var ballot in ballots)
            {
                if(seats.ContainsKey(ballot.StudentId) || ballot.Rankings.Length<=rank) continue;
                var subject=ballot.Rankings[rank];
                if(remaining.GetValueOrDefault(subject)<=0) continue;
                remaining[subject]--;
                seats.Add(ballot.StudentId,subject);
            }
        }
        int wait=0;
        return ballots.Select(b=>seats.TryGetValue(b.StudentId,out var subject)
            ? new Seat(b.StudentId,subject,null) : new Seat(b.StudentId,null,++wait)).ToList();
    }
}
