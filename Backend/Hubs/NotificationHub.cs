using System.Security.Claims;
using BTech.MultiTenancy;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace CollegeManagement.API.Hubs;

/// <summary>
/// Canteen realtime connections are scoped by tenant college and signed-in user.
/// Clients cannot join an arbitrary user's group.
/// </summary>
[Authorize]
public sealed class NotificationHub : Hub
{
    private readonly ITenantContext _tenant;
    public NotificationHub(ITenantContext tenant) => _tenant = tenant;

    public static string UserGroup(long collegeId, long userId) => $"Canteen_Tenant_{collegeId}_User_{userId}";

    public override async Task OnConnectedAsync()
    {
        var userIdClaim = Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? Context.User?.FindFirst("sub")?.Value
            ?? Context.User?.FindFirst("userId")?.Value;
        if (!_tenant.IsResolved || !long.TryParse(userIdClaim, out var userId) || userId <= 0)
            throw new HubException("Canteen realtime connection requires an authenticated tenant user.");
        await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(_tenant.CollegeId!.Value, userId));
        await base.OnConnectedAsync();
    }
}
