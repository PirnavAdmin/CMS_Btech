using System.Data;
using BTech.DTOs.Subscriptions;
using BTech.Repositories.Interfaces;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed class SubscriptionRuleException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public sealed class SubscriptionRepository(BTech.MultiTenancy.IMasterConnectionFactory masterConnections) : ISubscriptionRepository
{
    public async Task<SubscriptionRecord> UpdateAsync(long id, SaveSubscriptionDto request,
        long actorId, string traceId, CancellationToken cancellationToken)
    {
        await using var db = await masterConnections.OpenConnectionAsync(cancellationToken);
        await using var transaction = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);

        var existingOrgId = await db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition(
            "SELECT organization_id FROM organization_subscriptions WHERE subscription_id = @Id AND deleted_at IS NULL FOR UPDATE;",
            new { Id = id }, transaction, cancellationToken: cancellationToken));
        if (existingOrgId is null)
            throw new SubscriptionRuleException(404, "Subscription was not found.");
        if (existingOrgId.Value != request.OrganizationId)
            throw new SubscriptionRuleException(400, "The subscription must stay with its current organization.");

        var orgName = await db.QuerySingleOrDefaultAsync<string?>(new CommandDefinition(
            "SELECT college_name FROM colleges WHERE college_id = @OrgId AND deleted_at IS NULL LIMIT 1;",
            new { OrgId = existingOrgId.Value }, transaction, cancellationToken: cancellationToken));
        if (string.IsNullOrWhiteSpace(orgName))
            throw new SubscriptionRuleException(400, "Organization no longer exists.");

        var startDate = request.StartDate!.Value.ToDateTime(TimeOnly.MinValue);
        var endDate = request.EndDate!.Value.ToDateTime(TimeOnly.MinValue);
        var duplicateCount = await db.ExecuteScalarAsync<int>(new CommandDefinition(
            @"SELECT COUNT(*) FROM organization_subscriptions
              WHERE organization_id = @OrgId AND subscription_id <> @Id AND deleted_at IS NULL
                AND LOWER(TRIM(plan_name)) = LOWER(TRIM(@PlanName))
                AND billing_cycle = @Cycle
                AND start_date = DATE(@StartDate) AND end_date = DATE(@EndDate);",
            new
            {
                OrgId = existingOrgId.Value,
                Id = id,
                PlanName = request.PlanName.Trim(),
                Cycle = request.BillingCycle,
                StartDate = startDate,
                EndDate = endDate,
            }, transaction, cancellationToken: cancellationToken));
        if (duplicateCount > 0)
            throw new SubscriptionRuleException(409, "A subscription for this plan and term already exists for the organization.");

        await db.ExecuteAsync(new CommandDefinition(
            @"UPDATE organization_subscriptions
              SET plan_name = @PlanName,
                  billing_cycle = @Cycle,
                  price = @Price,
                  maximum_users = @MaxUsers,
                  status = @Status,
                  start_date = DATE(@StartDate),
                  end_date = DATE(@EndDate),
                  updated_at = UTC_TIMESTAMP()
              WHERE subscription_id = @Id AND deleted_at IS NULL;",
            new
            {
                Id = id,
                PlanName = request.PlanName.Trim(),
                Cycle = request.BillingCycle,
                Price = decimal.Round(request.Price, 2),
                MaxUsers = request.MaximumUsers,
                request.Status,
                StartDate = startDate,
                EndDate = endDate,
            }, transaction, cancellationToken: cancellationToken));

        var updated = await db.QuerySingleAsync<SubscriptionRecord>(new CommandDefinition(
            @"SELECT subscription_id AS SubscriptionId,
                     organization_id AS OrganizationId,
                     @OrgName AS OrganizationName,
                     plan_name AS PlanName,
                     billing_cycle AS BillingCycle,
                     price AS Price,
                     maximum_users AS MaximumUsers,
                     status AS Status,
                     DATE_FORMAT(start_date, '%Y-%m-%d') AS StartDate,
                     DATE_FORMAT(end_date, '%Y-%m-%d') AS EndDate,
                     created_at AS CreatedAt,
                     updated_at AS UpdatedAt
              FROM organization_subscriptions
              WHERE subscription_id = @Id AND deleted_at IS NULL;",
            new { Id = id, OrgName = orgName }, transaction, cancellationToken: cancellationToken));

        await transaction.CommitAsync(cancellationToken);
        return updated;
    }

    public async Task DeleteAsync(long id, long actorId, string traceId, CancellationToken cancellationToken)
    {
        await using var db = await masterConnections.OpenConnectionAsync(cancellationToken);
        await using var transaction = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);

        var row = await db.QuerySingleOrDefaultAsync<(long OrganizationId, string Status, DateTime EndDate)?>(new CommandDefinition(
            @"SELECT organization_id AS OrganizationId, status AS Status, end_date AS EndDate
              FROM organization_subscriptions
              WHERE subscription_id = @Id AND deleted_at IS NULL FOR UPDATE;",
            new { Id = id }, transaction, cancellationToken: cancellationToken));
        if (row is null)
            throw new SubscriptionRuleException(404, "Subscription was not found.");
        if (!string.Equals(row.Value.Status, "Cancelled", StringComparison.OrdinalIgnoreCase) || row.Value.EndDate.Date >= DateTime.UtcNow.Date)
            throw new SubscriptionRuleException(409, "Only cancelled subscriptions whose term has ended can be deleted.");

        await db.ExecuteAsync(new CommandDefinition(
            "UPDATE organization_subscriptions SET deleted_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP() WHERE subscription_id = @Id AND deleted_at IS NULL;",
            new { Id = id }, transaction, cancellationToken: cancellationToken));

        await transaction.CommitAsync(cancellationToken);
    }
}
