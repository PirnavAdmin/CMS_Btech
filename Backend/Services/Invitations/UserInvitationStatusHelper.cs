using BTech.Services;

namespace BTech.Services.Invitations;

public sealed class InvitationMetadataRow
{
    public long UserId { get; set; }
    public string? Email { get; set; }
    public int UserStatus { get; set; }
    public DateTime? DeletedAt { get; set; }
    public bool MustChangePassword { get; set; }
    public string? Purpose { get; set; }
    public string? DeliveryStatus { get; set; }
    public DateTime? IssuedAt { get; set; }
    public DateTime? LastEmailAttempt { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public DateTime? ConsumedAt { get; set; }
    public DateTime? SmtpAcceptedAt { get; set; }
    public int AttemptCount { get; set; }
    public bool CollegeActive { get; set; } = true;
    public bool Mapped { get; set; } = true;
    public bool SetupCompletedEvidence { get; set; }
}

public sealed record ComputedInvitationState(
    string AccountStatus,
    string InvitationStatus,
    string EmailStatus,
    DateTime? LastEmailAttempt,
    DateTime? ExpiresAt,
    int AttemptCount,
    int RetryAfterSeconds,
    bool CanResendRegistrationEmail);

public static class UserInvitationStatusHelper
{
    public static ComputedInvitationState Compute(InvitationMetadataRow row, DateTime? utcNow = null)
    {
        var now = utcNow ?? DateTime.UtcNow;
        var hasSetup = !row.MustChangePassword;
        var state = string.IsNullOrWhiteSpace(row.Email) || row.UserStatus != 1 || row.DeletedAt.HasValue || !row.CollegeActive || !row.Mapped
            ? "Unavailable"
            : !row.MustChangePassword
                ? (row.SetupCompletedEvidence ? "Accepted" : "Setup Complete")
                : string.IsNullOrEmpty(row.DeliveryStatus) || row.Purpose != "setup" || row.DeliveryStatus == "pending"
                    ? "Not Created"
                    : row.DeliveryStatus == "sending" && row.IssuedAt.HasValue && row.IssuedAt.Value > now.AddSeconds(-InvitationPolicy.SendingLeaseSeconds)
                        ? "Sending"
                        : row.DeliveryStatus is "failed" or "sending"
                            ? "Email Failed"
                            : row.ConsumedAt.HasValue || (row.ExpiresAt.HasValue && row.ExpiresAt.Value <= now)
                                ? "Expired"
                                : "Pending Invitation";

        var emailStatus = row.DeliveryStatus == "sent" && row.SmtpAcceptedAt.HasValue
            ? "Accepted"
            : row.DeliveryStatus == "failed"
                ? "Failed"
                : state == "Sending"
                    ? "Sending"
                    : string.IsNullOrEmpty(row.DeliveryStatus)
                        ? "Not Sent"
                        : "Unknown";

        var accountStatus = row.UserStatus != 1 || row.DeletedAt.HasValue
            ? "Suspended"
            : hasSetup
                ? "Active"
                : "Pending Invitation";

        var retryAfter = row.IssuedAt.HasValue && !string.IsNullOrEmpty(row.DeliveryStatus) && row.DeliveryStatus != "pending"
            ? InvitationPolicy.RetryAfter(row.IssuedAt.Value, row.DeliveryStatus, now)
            : 0;

        var canResend = row.MustChangePassword && state is "Pending Invitation" or "Expired" or "Email Failed" or "Not Created";

        return new ComputedInvitationState(
            accountStatus,
            state,
            emailStatus,
            Utc(row.LastEmailAttempt),
            Utc(row.ExpiresAt),
            row.AttemptCount,
            retryAfter,
            canResend);
    }

    public static string ResolveUserType(IEnumerable<string>? roleCodes, string? employeeCategory = null)
    {
        var normalized = (roleCodes ?? [])
            .Where(r => !string.IsNullOrWhiteSpace(r))
            .Select(CanonicalRoleCode.Normalize)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        if (normalized.Contains("SUPER_ADMIN")) return "Super Admin";
        if (normalized.Contains("COLLEGE_ADMIN")) return "Admin";
        if (normalized.Any(r => r.Contains("NON_TEACHING") || r.Contains("LIBRARIAN") || r.Contains("LAB_ASSISTANT") || r.Contains("ACCOUNTANT")))
            return "Non-Teaching Staff";
        if (normalized.Any(r => r is "FACULTY" or "TEACHING_FACULTY" or "HOD"))
            return "Teaching Staff";
        if (!string.IsNullOrWhiteSpace(employeeCategory))
        {
            if (employeeCategory.Contains("non", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("librar", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("lab", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("clerk", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("account", StringComparison.OrdinalIgnoreCase))
                return "Non-Teaching Staff";
            if (employeeCategory.Contains("teach", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("prof", StringComparison.OrdinalIgnoreCase)
                || employeeCategory.Contains("lectur", StringComparison.OrdinalIgnoreCase))
                return "Teaching Staff";
        }
        return normalized.Count > 0 ? "Staff" : "User";
    }

    public static DateTime? Utc(DateTime? value) =>
        value.HasValue ? DateTime.SpecifyKind(value.Value, DateTimeKind.Utc) : null;
}
