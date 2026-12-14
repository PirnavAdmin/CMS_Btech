using System.Collections.Concurrent;
using BTech.UserAccess;

namespace BTech.Services.Invitations;

/// <summary>
/// Enforces per-actor burst rate limiting across registration email resends.
/// Per-target cooldowns are enforced persistently in the invitation store.
/// </summary>
public sealed class ResendRateLimiter(TimeProvider clock)
{
    public const int ActorWindowSeconds = 60;
    public const int MaxRequestsPerActorWindow = 10;

    private readonly ConcurrentDictionary<string, Queue<DateTimeOffset>> _actorWindows = new();

    public void CheckActorLimit(long actorUserId, bool isSuperAdminActor, long targetUserId, long? collegeId)
    {
        var key = $"{(isSuperAdminActor ? "SA" : "U")}:{actorUserId}";
        var now = clock.GetUtcNow();
        var cutoff = now.AddSeconds(-ActorWindowSeconds);
        var queue = _actorWindows.GetOrAdd(key, _ => new Queue<DateTimeOffset>());

        lock (queue)
        {
            while (queue.Count > 0 && queue.Peek() <= cutoff)
            {
                queue.Dequeue();
            }

            if (queue.Count >= MaxRequestsPerActorWindow)
            {
                var retryAfter = Math.Max(1, (int)Math.Ceiling((queue.Peek().AddSeconds(ActorWindowSeconds) - now).TotalSeconds));
                throw new UserAccountRequestException(
                    429,
                    "RESEND_RATE_LIMITED",
                    "Too many registration email resend requests. Wait before trying again.",
                    targetUserId,
                    collegeId)
                {
                    RetryAfterSeconds = retryAfter
                };
            }

            queue.Enqueue(now);
        }
    }
}
