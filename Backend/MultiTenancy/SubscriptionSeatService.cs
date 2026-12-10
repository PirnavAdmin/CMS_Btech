using Dapper;

namespace BTech.MultiTenancy;

public sealed record SeatCheckResult(bool Allowed, int ActiveSeats, int MaxSeats, string? Message = null);

public interface ISubscriptionSeatService
{
    Task<SeatCheckResult> CheckSeatAvailabilityAsync(long organizationId, int requestedSeats = 1, CancellationToken cancellationToken = default);
    Task AllocateSeatAsync(long organizationId, long collegeId, long tenantUserId, string? email, CancellationToken cancellationToken = default);
    Task ReleaseSeatAsync(long collegeId, long tenantUserId, CancellationToken cancellationToken = default);
}

public sealed class SubscriptionSeatService : ISubscriptionSeatService
{
    private readonly IMasterConnectionFactory _masterFactory;

    public SubscriptionSeatService(IMasterConnectionFactory masterFactory)
    {
        _masterFactory = masterFactory;
    }

    public async Task<SeatCheckResult> CheckSeatAvailabilityAsync(
        long organizationId,
        int requestedSeats = 1,
        CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        var maxSeats = await conn.ExecuteScalarAsync<int?>(
            new CommandDefinition(
                """
                SELECT maximum_users
                FROM organization_subscriptions
                WHERE organization_id = @OrgId
                  AND UPPER(status) = 'ACTIVE'
                  AND end_date >= CURDATE()
                ORDER BY end_date DESC, subscription_id DESC
                LIMIT 1;
                """,
                new { OrgId = organizationId },
                cancellationToken: cancellationToken));

        if (!maxSeats.HasValue)
        {
            return new SeatCheckResult(false, 0, 0, "No active organization subscription found.");
        }

        var activeSeats = await conn.ExecuteScalarAsync<int>(
            new CommandDefinition(
                "SELECT COUNT(*) FROM organization_user_seats WHERE organization_id = @OrgId AND is_active = 1;",
                new { OrgId = organizationId },
                cancellationToken: cancellationToken));

        if (activeSeats + requestedSeats > maxSeats.Value)
        {
            return new SeatCheckResult(
                false,
                activeSeats,
                maxSeats.Value,
                $"Organization seat limit reached ({activeSeats}/{maxSeats.Value}). Upgrade your subscription to add more users.");
        }

        return new SeatCheckResult(true, activeSeats, maxSeats.Value);
    }

    public async Task AllocateSeatAsync(
        long organizationId,
        long collegeId,
        long tenantUserId,
        string? email,
        CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        await using var tx = await conn.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);

        var maxSeats = await conn.ExecuteScalarAsync<int?>(
            new CommandDefinition(
                """
                SELECT maximum_users
                FROM organization_subscriptions
                WHERE organization_id = @OrgId
                  AND UPPER(status) = 'ACTIVE'
                  AND end_date >= CURDATE()
                ORDER BY end_date DESC, subscription_id DESC
                LIMIT 1
                FOR UPDATE;
                """,
                new { OrgId = organizationId },
                transaction: tx,
                cancellationToken: cancellationToken));

        if (maxSeats.HasValue)
        {
            var activeSeats = await conn.ExecuteScalarAsync<int>(
                new CommandDefinition(
                    "SELECT COUNT(*) FROM organization_user_seats WHERE organization_id = @OrgId AND is_active = 1;",
                    new { OrgId = organizationId },
                    transaction: tx,
                    cancellationToken: cancellationToken));

            var alreadyHasSeat = await conn.ExecuteScalarAsync<int>(
                new CommandDefinition(
                    "SELECT COUNT(*) FROM organization_user_seats WHERE organization_id = @OrgId AND college_id = @CollegeId AND tenant_user_id = @UserId AND is_active = 1;",
                    new { OrgId = organizationId, CollegeId = collegeId, UserId = tenantUserId },
                    transaction: tx,
                    cancellationToken: cancellationToken));

            if (alreadyHasSeat == 0 && activeSeats >= maxSeats.Value)
            {
                await tx.RollbackAsync(cancellationToken);
                throw new InvalidOperationException($"Organization seat limit reached ({activeSeats}/{maxSeats.Value}).");
            }
        }

        await conn.ExecuteAsync(
            new CommandDefinition(
                """
                INSERT INTO organization_user_seats (organization_id, college_id, tenant_user_id, email, is_active, allocated_at, released_at)
                VALUES (@OrgId, @CollegeId, @UserId, @Email, 1, UTC_TIMESTAMP(), NULL)
                ON DUPLICATE KEY UPDATE
                    email = VALUES(email),
                    is_active = 1,
                    released_at = NULL;
                """,
                new { OrgId = organizationId, CollegeId = collegeId, UserId = tenantUserId, Email = email },
                transaction: tx,
                cancellationToken: cancellationToken));

        await tx.CommitAsync(cancellationToken);
    }

    public async Task ReleaseSeatAsync(long collegeId, long tenantUserId, CancellationToken cancellationToken = default)
    {
        await using var conn = await _masterFactory.OpenConnectionAsync(cancellationToken);
        await conn.ExecuteAsync(
            new CommandDefinition(
                """
                UPDATE organization_user_seats
                SET is_active = 0, released_at = UTC_TIMESTAMP()
                WHERE college_id = @CollegeId AND tenant_user_id = @UserId AND is_active = 1;
                """,
                new { CollegeId = collegeId, UserId = tenantUserId },
                cancellationToken: cancellationToken));
    }
}
