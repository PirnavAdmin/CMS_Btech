using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace BTech.Hubs;

[Authorize]
public sealed class TransportHub : Hub
{
    public Task JoinCollegeGroup(long collegeId)
        => Groups.AddToGroupAsync(Context.ConnectionId, $"transport-college-{collegeId}");

    public Task JoinTripGroup(long tripId)
        => Groups.AddToGroupAsync(Context.ConnectionId, $"transport-trip-{tripId}");
}
