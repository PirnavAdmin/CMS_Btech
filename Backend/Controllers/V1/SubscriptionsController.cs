using System.Globalization;
using System.Security.Claims;
using Dapper;
using BTech.Data;
using BTech.DTOs.Subscriptions;
using BTech.Models;
using BTech.Services.Implementations;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize(Roles = "SUPER_ADMIN")]
[Route("api/v1/subscriptions")]
public sealed class SubscriptionsController(ApplicationDbContext db, ISubscriptionService subscriptions,
    BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
    ILogger<SubscriptionsController> logger) : ControllerBase
{
    private IQueryable<OrganizationSubscription> ActiveRecords => db.OrganizationSubscriptions.AsNoTracking()
        .Where(subscription => subscription.DeletedAt == null);

    private IQueryable<SubscriptionDetails> SubscriptionDetailsQuery =>
        from subscription in ActiveRecords
        join organization in db.Colleges.AsNoTracking().Where(item => item.DeletedAt == null)
            on subscription.OrganizationId equals organization.CollegeId
        select new SubscriptionDetails
        {
            Subscription = subscription,
            OrganizationName = organization.CollegeName,
            AccessedUsersCount = 0,
        };

    private sealed class SubscriptionDetails
    {
        public required OrganizationSubscription Subscription { get; init; }
        public required string OrganizationName { get; init; }
        public int AccessedUsersCount { get; set; }

        public SubscriptionRecord ToRecord() =>
            SubscriptionsController.ToRecord(Subscription, OrganizationName, AccessedUsersCount);
    }

    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] bool includeUsage = true)
    {
        var rows = await SubscriptionDetailsQuery.OrderByDescending(row => row.Subscription.CreatedAt)
            .ToListAsync();
        if (includeUsage)
            await PopulateAccessedUsersAsync(rows, HttpContext.RequestAborted);

        return Ok(new { success = true, data = rows.Select(row => row.ToRecord()) });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        var row = await SubscriptionDetailsQuery.FirstOrDefaultAsync(item => item.Subscription.SubscriptionId == id);

        if (row != null)
            await PopulateAccessedUsersAsync([row], HttpContext.RequestAborted);

        return row == null
            ? NotFound(new { success = false, message = "Subscription was not found." })
            : Ok(new { success = true, data = row.ToRecord() });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveSubscriptionDto request)
    {
        if (SubscriptionService.Normalize(request, requireLaterEndDate: false) is { } error)
            return BadRequest(new { success = false, message = error });

        if (request.Status is not ("Active" or "Trial"))
            return BadRequest(new { success = false, message = "New subscriptions must be Active or Trial." });

        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, "Asia/Kolkata"));
        if (request.StartDate < today || request.EndDate < today)
            return BadRequest(new { success = false, message = "Past dates are not allowed. Select today or a future date." });

        var organizationName = await db.Colleges.AsNoTracking()
            .Where(item => item.CollegeId == request.OrganizationId && item.DeletedAt == null)
            .Select(item => item.CollegeName)
            .FirstOrDefaultAsync();
        if (organizationName == null)
            return BadRequest(new { success = false, message = "Select an active organization." });

        var subscription = new OrganizationSubscription
        {
            OrganizationId = request.OrganizationId,
            PlanName = request.PlanName.Trim(),
            BillingCycle = request.BillingCycle,
            Price = decimal.Round(request.Price, 2),
            MaximumUsers = request.MaximumUsers,
            Status = request.Status,
            StartDate = request.StartDate!.Value,
            EndDate = request.EndDate!.Value,
            UpdatedAt = DateTime.UtcNow,
        };
        db.OrganizationSubscriptions.Add(subscription);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = subscription.SubscriptionId },
            new { success = true, data = ToRecord(subscription, organizationName, 0) });
    }

    [HttpPut("{id:long}")]
    public Task<IActionResult> Update(long id, [FromBody] SaveSubscriptionDto request, CancellationToken cancellationToken) =>
        ExecuteMutation(id, async actorId =>
        {
            if (SubscriptionService.Normalize(request, requireLaterEndDate: false) is { } error)
                return BadRequest(new { success = false, message = error });

            var updated = await subscriptions.UpdateAsync(id, request, actorId, HttpContext.TraceIdentifier, cancellationToken);
            return Ok(new { success = true, data = updated with { AccessedUsersCount = 0 } });
        });

    [HttpDelete("{id:long}")]
    public Task<IActionResult> Delete(long id, CancellationToken cancellationToken) =>
        ExecuteMutation(id, async actorId =>
        {
            await subscriptions.DeleteAsync(id, actorId, HttpContext.TraceIdentifier, cancellationToken);
            return NoContent();
        });

    private async Task<IActionResult> ExecuteMutation(long id, Func<long, Task<IActionResult>> execute)
    {
        if (!long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"),
                out var actorId) || actorId <= 0)
            return Unauthorized();
        if (id <= 0)
            return BadRequest(new { success = false, message = "Enter a valid subscription ID." });

        try
        {
            return await execute(actorId);
        }
        catch (BTech.Repositories.Implementations.SubscriptionRuleException exception)
        {
            return StatusCode(exception.StatusCode, new { success = false, message = exception.Message });
        }
        catch (MySqlException exception) when (exception.Number is 60001 or 60002 or 60003 or 60004 or 60005 or 60006)
        {
            return exception.Number switch
            {
                60001 => NotFound(new { success = false, message = "Subscription was not found." }),
                60002 => BadRequest(new { success = false, message = "The subscription must stay with its current organization." }),
                60003 => Conflict(new { success = false, message = "A subscription for this plan and term already exists for the organization." }),
                60004 => Conflict(new { success = false, message = "Only cancelled subscriptions whose term has ended can be deleted." }),
                60006 => Conflict(new { success = false, message = exception.Message }),
                _ => Conflict(new { success = false, message = "This subscription has a billing dependency that must be reviewed before deletion." }),
            };
        }
        catch (Exception exception) when (!HttpContext.RequestAborted.IsCancellationRequested)
        {
            logger.LogError(exception, "Subscription mutation failed. SubscriptionId={SubscriptionId}, TraceId={TraceId}",
                id, HttpContext.TraceIdentifier);
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                success = false,
                message = "The subscription change could not be completed.",
                correlationId = HttpContext.TraceIdentifier,
            });
        }
    }

    private static SubscriptionRecord ToRecord(OrganizationSubscription subscription, string organizationName, int accessedUsersCount) => new(
        subscription.SubscriptionId,
        subscription.OrganizationId,
        organizationName,
        subscription.PlanName,
        subscription.BillingCycle,
        subscription.Price,
        subscription.MaximumUsers,
        subscription.Status,
        subscription.StartDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        subscription.EndDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        subscription.CreatedAt,
        subscription.UpdatedAt) { AccessedUsersCount = accessedUsersCount };

    private async Task PopulateAccessedUsersAsync(IReadOnlyCollection<SubscriptionDetails> rows, CancellationToken cancellationToken)
    {
        foreach (var row in rows)
        {
            try
            {
                await using var connection = await tenantConnections.OpenConnectionForCollegeAsync(
                    row.Subscription.OrganizationId, cancellationToken);
                row.AccessedUsersCount = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
                    "SELECT COUNT(*) FROM users WHERE status = 1 AND deleted_at IS NULL;",
                    cancellationToken: cancellationToken));
            }
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(exception,
                    "Could not load accessed-user count. OrganizationId={OrganizationId}, SubscriptionId={SubscriptionId}",
                    row.Subscription.OrganizationId, row.Subscription.SubscriptionId);
                row.AccessedUsersCount = 0;
            }
        }
    }
}
