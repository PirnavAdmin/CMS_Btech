using BTech.DTOs.Electives;
namespace BTech.Services.Interfaces;

public interface IElectiveProposalService
{
    Task<object> CatalogAsync(CancellationToken ct);
    Task<object> RecordsAsync(ProposalPage page,CancellationToken ct);
    Task<object> StudentAsync(long studentId,ProposalPage page,CancellationToken ct);
    Task<object> SummaryAsync(ProposalPage page,CancellationToken ct);
    Task<object> RescheduleAsync(long id,ProposalSchedule input,CancellationToken ct);
    Task<object> ListAsync(ProposalPage page,bool student,CancellationToken ct);
    Task<object> DetailsAsync(long id,bool student,CancellationToken ct);
    Task<object> SaveAsync(long? id,ProposalDraft draft,CancellationToken ct);
    Task<object> MoveAsync(long id,ProposalAction action,ProposalStep input,CancellationToken ct);
    Task<object> MonitorAsync(long id,ProposalPage page,bool waitlistOnly,CancellationToken ct);
    Task<object> PreferencesAsync(long id,PreferenceInput input,CancellationToken ct);
}
