using BTech.DTOs.Electives;
namespace BTech.Repositories.Interfaces;

public interface IElectiveProposalRepository
{
    Task<object> CatalogAsync(ProposalActor actor,CancellationToken ct);
    Task<object> RecordsAsync(ProposalActor actor,ProposalPage page,CancellationToken ct);
    Task<object> StudentAsync(ProposalActor actor,long studentId,ProposalPage page,CancellationToken ct);
    Task<object> SummaryAsync(ProposalActor actor,ProposalPage page,CancellationToken ct);
    Task PromoteWaitlistAsync(long collegeId,CancellationToken ct);
    Task<object> RescheduleAsync(ProposalActor actor,long id,ProposalSchedule input,CancellationToken ct);
    Task<object> ListAsync(ProposalActor actor,ProposalPage page,CancellationToken ct);
    Task<object> DetailsAsync(ProposalActor actor,long id,CancellationToken ct);
    Task<object> SaveAsync(ProposalActor actor,long? id,ProposalDraft draft,CancellationToken ct);
    Task<object> MoveAsync(ProposalActor actor,long id,ProposalAction action,ProposalStep input,CancellationToken ct);
    Task<object> MonitorAsync(ProposalActor actor,long id,ProposalPage page,bool waitlistOnly,CancellationToken ct);
    Task<object> PreferencesAsync(ProposalActor actor,long id,PreferenceInput input,CancellationToken ct);
}
