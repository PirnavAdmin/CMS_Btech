using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using BTech.Models;
using BTech.MultiTenancy;
using BTech.UserAccess;
using Dapper;
using Microsoft.Extensions.Options;
using MySqlConnector;

namespace BTech.Services.Invitations;

public sealed class InviteSuperAdminRequest
{
    [Required, StringLength(150, MinimumLength = 1)]
    public string FullName { get; set; } = "";

    [Required, EmailAddress, StringLength(150)]
    public string Email { get; set; } = "";

    [RegularExpression(@"^\+?[0-9]{7,14}$")]
    public string? Mobile { get; set; }
}

public sealed record SuperAdminInvitationItem(
    long SuperAdminId,
    long UserId,
    string? EmployeeUserId,
    string FullName,
    string Email,
    string? Mobile,
    int Status,
    bool MustChangePassword,
    DateTime? LastLoginAt,
    DateTime CreatedAt,
    string AccountStatus,
    string InvitationStatus,
    string EmailStatus,
    DateTime? LastEmailAttempt,
    DateTime? ExpiresAt,
    int AttemptCount,
    int RetryAfterSeconds,
    bool CanResendRegistrationEmail,
    string? DeliveryErrorCode,
    string? CorrelationId);

/// <summary>
/// Manages registration invitations, cooldowns, and link redemption for Platform Super Admins.
/// </summary>
public sealed class SuperAdminInvitationService(
    IMasterConnectionFactory masterFactory,
    ITenantConnectionFactory tenantConnections,
    IOptions<MultiTenancySettings> multiTenancyOptions,
    IEmailService emailService,
    IConfiguration config,
    IHostEnvironment environment,
    IOptions<SmtpSettings> smtpOptions,
    TimeProvider clock,
    IHttpContextAccessor http,
    ResendRateLimiter rateLimiter,
    ILogger<SuperAdminInvitationService> logger)
{
    private const string EnsureTableSql = """
        CREATE TABLE IF NOT EXISTS super_admin_invitations (
          super_admin_id BIGINT NOT NULL PRIMARY KEY,
          token_hash VARCHAR(64) NOT NULL,
          purpose VARCHAR(20) NOT NULL DEFAULT 'setup',
          recipient_email VARCHAR(150) NOT NULL,
          delivery_status VARCHAR(20) NOT NULL DEFAULT 'pending',
          delivery_error_code VARCHAR(80) NULL,
          smtp_accepted_at DATETIME NULL,
          attempt_count INT NOT NULL DEFAULT 0,
          last_attempt_at DATETIME NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          expires_at DATETIME NOT NULL,
          consumed_at DATETIME NULL,
          correlation_id VARCHAR(64) NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
        """;

    private async Task<MySqlConnection> OpenMasterAsync(CancellationToken ct = default)
    {
        var conn = multiTenancyOptions.Value.Enabled
            ? await masterFactory.OpenConnectionAsync(ct)
            : await tenantConnections.OpenConnectionAsync(ct);
        if (multiTenancyOptions.Value.Enabled)
            await conn.ExecuteAsync(new CommandDefinition(EnsureTableSql, cancellationToken: ct));
        return conn;
    }

    private static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();

    public async Task<(SuperAdminInvitationItem[] Items, long TotalCount)> ListAsync(
        string? search, int pageNumber = 1, int pageSize = 50, CancellationToken ct = default)
    {
        if (pageNumber < 1 || pageSize < 1 || pageSize > 200)
            throw new ArgumentException("Use a positive pageNumber and pageSize between 1 and 200.");

        await using var conn = await OpenMasterAsync(ct);
        var like = string.IsNullOrWhiteSpace(search) ? null : $"%{search.Trim()}%";
        var offset = ((long)pageNumber - 1) * pageSize;

        if (!multiTenancyOptions.Value.Enabled)
        {
            const string singleDbFilter = """
                FROM users u
                INNER JOIN user_roles ur ON ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
                INNER JOIN roles r ON r.role_id = ur.role_id AND r.status = 1 AND r.deleted_at IS NULL
                  AND UPPER(REPLACE(REPLACE(TRIM(r.role_code), ' ', '_'), '-', '_')) IN ('SUPER_ADMIN', 'SUPERADMIN')
                LEFT JOIN user_access_invitations i ON i.user_id = u.user_id
                WHERE u.deleted_at IS NULL
                  AND (@search IS NULL OR u.full_name LIKE @search OR u.email LIKE @search OR u.employee_user_id LIKE @search)
                """;
            var totalSingle = await conn.ExecuteScalarAsync<long>(
                new CommandDefinition("SELECT COUNT(DISTINCT u.user_id) " + singleDbFilter, new { search = like }, cancellationToken: ct));
            var rowsSingle = (await conn.QueryAsync<SuperAdminRow>(new CommandDefinition("""
                SELECT DISTINCT
                    u.user_id AS SuperAdminId, u.employee_user_id AS EmployeeUserId, u.full_name AS FullName,
                    u.email AS Email, u.mobile AS Mobile, u.status AS Status, u.must_change_password AS MustChangePassword,
                    u.last_login_at AS LastLoginAt, u.created_at AS CreatedAt,
                    i.user_id AS InvitationId, i.purpose AS Purpose, i.delivery_status AS DeliveryStatus,
                    i.created_at AS IssuedAt, i.last_attempt_at AS LastEmailAttempt, i.expires_at AS ExpiresAt,
                    i.consumed_at AS ConsumedAt, i.smtp_accepted_at AS SmtpAcceptedAt, i.attempt_count AS AttemptCount,
                    i.delivery_error_code AS DeliveryErrorCode, i.correlation_id AS CorrelationId
                """ + singleDbFilter + " ORDER BY u.user_id DESC LIMIT @pageSize OFFSET @offset;",
                new { search = like, pageSize, offset }, cancellationToken: ct))).ToList();
            return (rowsSingle.Select(r => MapItem(r, clock.GetUtcNow().UtcDateTime)).ToArray(), totalSingle);
        }

        const string masterFilter = """
            FROM super_admins sa
            LEFT JOIN super_admin_invitations i ON i.super_admin_id = sa.super_admin_id
            WHERE sa.deleted_at IS NULL
              AND (@search IS NULL OR sa.full_name LIKE @search OR sa.email LIKE @search OR sa.employee_user_id LIKE @search)
            """;

        var total = await conn.ExecuteScalarAsync<long>(
            new CommandDefinition("SELECT COUNT(*) " + masterFilter, new { search = like }, cancellationToken: ct));
        var rows = (await conn.QueryAsync<SuperAdminRow>(new CommandDefinition("""
            SELECT
                sa.super_admin_id AS SuperAdminId, sa.employee_user_id AS EmployeeUserId, sa.full_name AS FullName,
                sa.email AS Email, sa.mobile AS Mobile, sa.status AS Status, sa.must_change_password AS MustChangePassword,
                sa.last_login_at AS LastLoginAt, sa.created_at AS CreatedAt,
                i.super_admin_id AS InvitationId, i.purpose AS Purpose, i.delivery_status AS DeliveryStatus,
                i.created_at AS IssuedAt, i.last_attempt_at AS LastEmailAttempt, i.expires_at AS ExpiresAt,
                i.consumed_at AS ConsumedAt, i.smtp_accepted_at AS SmtpAcceptedAt, i.attempt_count AS AttemptCount,
                i.delivery_error_code AS DeliveryErrorCode, i.correlation_id AS CorrelationId
            """ + masterFilter + " ORDER BY sa.super_admin_id DESC LIMIT @pageSize OFFSET @offset;",
            new { search = like, pageSize, offset }, cancellationToken: ct))).ToList();

        var now = clock.GetUtcNow().UtcDateTime;
        return (rows.Select(r => MapItem(r, now)).ToArray(), total);
    }

    public async Task<object> CreateAndInviteAsync(
        InviteSuperAdminRequest request, long actorId, string trace, CancellationToken ct = default)
    {
        if (!multiTenancyOptions.Value.Enabled)
            throw new InvalidOperationException("Super Admin creation in single-database mode is not supported through this endpoint.");

        ValidateEmailConfiguration();
        var email = request.Email.Trim().ToLowerInvariant();
        var fullName = request.FullName.Trim();
        var mobile = string.IsNullOrWhiteSpace(request.Mobile) ? null : request.Mobile.Trim();

        long superAdminId;
        await using (var conn = await OpenMasterAsync(ct))
        {
            await using var tx = await conn.BeginTransactionAsync(ct);
            var dupEmail = await conn.ExecuteScalarAsync<int>(
                new CommandDefinition("SELECT COUNT(*) FROM super_admins WHERE LOWER(email) = LOWER(@email) AND deleted_at IS NULL;", new { email }, tx, cancellationToken: ct));
            if (dupEmail > 0)
                throw new OnboardingConflictException("SUPER_ADMIN_EMAIL_CONFLICT", "A Super Admin account with this email already exists. Use Resend Registration Email instead.");

            if (!string.IsNullOrWhiteSpace(mobile))
            {
                var dupMobile = await conn.ExecuteScalarAsync<int>(
                    new CommandDefinition("SELECT COUNT(*) FROM super_admins WHERE mobile = @mobile AND deleted_at IS NULL;", new { mobile }, tx, cancellationToken: ct));
                if (dupMobile > 0)
                    throw new OnboardingConflictException("SUPER_ADMIN_MOBILE_CONFLICT", "A Super Admin account with this mobile number already exists.");
            }

            var hash = BCrypt.Net.BCrypt.HashPassword(Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), 12);
            await conn.ExecuteAsync(new CommandDefinition("""
                INSERT INTO super_admins (employee_user_id, full_name, email, mobile, password_hash, must_change_password, access_version, status, created_at, updated_at)
                VALUES (@empId, @fullName, @email, @mobile, @hash, 1, 1, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP());
                """, new { empId = "SA_" + Guid.NewGuid().ToString("N")[..12].ToUpperInvariant(), fullName, email, mobile, hash }, tx, cancellationToken: ct));
            superAdminId = await conn.ExecuteScalarAsync<long>(new CommandDefinition("SELECT LAST_INSERT_ID();", transaction: tx, cancellationToken: ct));
            await tx.CommitAsync(ct);
        }

        try
        {
            var delivery = await SendInternalAsync(superAdminId, actorId, trace, reset: false, skipActorCheck: false, ct);
            return new { superAdminId, userId = superAdminId, email, accountSaved = true, emailStatus = "SENT", setupRequired = true, smtpAccepted = true, delivery };
        }
        catch (AccountInvitationDeliveryException ex)
        {
            ex.AccountCreated = true;
            throw;
        }
    }

    public Task<object> ResendAsync(
        long superAdminId, long actorId, string trace, bool reset = false, CancellationToken ct = default)
    {
        if (superAdminId <= 0)
            throw new UserAccountRequestException(400, "INVALID_USER_ID", "Use a positive superAdminId.", superAdminId);
        if (superAdminId == actorId)
            throw new ArgumentException("Use self-service profile/password routes for your own account.");

        rateLimiter.CheckActorLimit(actorId, isSuperAdminActor: true, superAdminId, null);
        return SendInternalAsync(superAdminId, actorId, trace, reset, skipActorCheck: true, ct);
    }

    private async Task<object> SendInternalAsync(
        long superAdminId, long actorId, string trace, bool reset, bool skipActorCheck, CancellationToken ct)
    {
        if (!multiTenancyOptions.Value.Enabled)
            return await SendSingleDatabaseAsync(superAdminId, actorId, trace, reset, ct);

        ValidateEmailConfiguration();
        var origin = PasswordSetupUrl.Resolve(config, environment);
        var now = clock.GetUtcNow().UtcDateTime;
        var expiresAt = now.AddHours(24);
        var token = "ua_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        var tokenHash = Hash(token);

        SuperAdminAccountRow? sa;
        await using (var conn = await OpenMasterAsync(ct))
        {
            await using var tx = await conn.BeginTransactionAsync(ct);
            sa = await conn.QuerySingleOrDefaultAsync<SuperAdminAccountRow>(new CommandDefinition("""
                SELECT super_admin_id AS SuperAdminId, full_name AS FullName, email AS Email,
                       status AS Status, must_change_password AS MustChangePassword
                FROM super_admins
                WHERE super_admin_id = @superAdminId AND deleted_at IS NULL
                FOR UPDATE;
                """, new { superAdminId }, tx, cancellationToken: ct));

            if (sa is null)
                throw new UserAccountRequestException(404, "USER_ACCOUNT_NOT_FOUND", "No non-deleted Super Admin account exists for this ID.", superAdminId);
            if (sa.Status != 1 || string.IsNullOrWhiteSpace(sa.Email))
                throw new UserAccountRequestException(409, "USER_NOT_ELIGIBLE_FOR_SETUP_EMAIL", "The Super Admin account must be active and have a valid email address.", superAdminId);
            if (!reset && !sa.MustChangePassword)
                throw new UserAccountRequestException(409, "INITIAL_SETUP_ALREADY_COMPLETED", "Initial setup is complete. Use password reset for a password reset link.", superAdminId);

            var recent = await conn.QuerySingleOrDefaultAsync<ReservationRow>(new CommandDefinition("""
                SELECT delivery_status AS Status, created_at AS CreatedAt
                FROM super_admin_invitations
                WHERE super_admin_id = @superAdminId;
                """, new { superAdminId }, tx, cancellationToken: ct));

            var retryAfter = recent is null || recent.Status == "pending"
                ? 0
                : InvitationPolicy.RetryAfter(recent.CreatedAt, recent.Status, now);
            if (retryAfter > 0)
            {
                throw new UserAccountRequestException(
                    429,
                    "INVITATION_RATE_LIMITED",
                    "A registration email was recently attempted or is sending. Wait for Retry-After before retrying.",
                    superAdminId)
                {
                    RetryAfterSeconds = retryAfter
                };
            }

            await conn.ExecuteAsync(new CommandDefinition("""
                INSERT INTO super_admin_invitations
                    (super_admin_id, token_hash, purpose, recipient_email, delivery_status, created_at, expires_at, attempt_count, last_attempt_at, correlation_id)
                VALUES
                    (@superAdminId, @tokenHash, @purpose, @email, 'sending', @now, @expiresAt, 1, @now, @trace)
                ON DUPLICATE KEY UPDATE
                    token_hash = VALUES(token_hash),
                    purpose = VALUES(purpose),
                    recipient_email = VALUES(recipient_email),
                    expires_at = VALUES(expires_at),
                    delivery_status = 'sending',
                    created_at = VALUES(created_at),
                    consumed_at = NULL,
                    delivery_error_code = NULL,
                    smtp_accepted_at = NULL,
                    attempt_count = attempt_count + 1,
                    last_attempt_at = @now,
                    correlation_id = @trace;
                """, new
            {
                superAdminId,
                tokenHash,
                purpose = reset ? "reset" : "setup",
                email = sa.Email.Trim(),
                now,
                expiresAt,
                trace
            }, tx, cancellationToken: ct));

            await tx.CommitAsync(ct);
        }

        var account = new InvitationAccount(sa.SuperAdminId, null, sa.Email.Trim(), sa.FullName, "Platform Administration", "Super Admin");
        var setupUrl = PasswordSetupUrl.BuildLink(origin, account.Email, token);
        var subject = reset ? "Pirnav Engineering College – Password Reset" : AccountInvitationEmail.WelcomeSubject;
        var htmlBody = AccountInvitationEmail.Build(account, setupUrl, config, environment, origin, reset, smtpOptions.Value.FromEmail);

        try
        {
            await emailService.SendEmailAsync(account.Email, subject, htmlBody);
        }
        catch (Exception ex)
        {
            var detail = ex as EmailDeliveryException;
            var error = detail?.ProviderCode ?? "SMTP_UNEXPECTED_ERROR";
            logger.LogError("Super Admin setup email failed. CorrelationId={CorrelationId}, SuperAdminId={SuperAdminId}, ProviderCode={ProviderCode}, ErrorType={ErrorType}",
                trace, superAdminId, error, detail?.ErrorType ?? ex.GetType().Name);
            var saved = await FinishDeliveryAsync(account, tokenHash, accepted: false, error, ct);
            throw new AccountInvitationDeliveryException(account, saved ? "failed" : "unknown", false, reset);
        }

        if (!await FinishDeliveryAsync(account, tokenHash, accepted: true, null, ct))
            throw new AccountInvitationDeliveryException(account, "unknown", true, reset);

        logger.LogInformation("Super Admin registration email sent. CorrelationId={CorrelationId}, SuperAdminId={SuperAdminId}, ActorId={ActorId}",
            trace, superAdminId, actorId);

        return new
        {
            userId = superAdminId,
            superAdminId,
            email = account.Email,
            userType = "SUPER_ADMIN",
            accountSaved = true,
            emailStatus = "SENT",
            invitationStatus = "sent",
            smtpAccepted = true,
            smtpAcceptanceStatus = "Confirmed",
            inboxDelivery = "Unverified",
            linkPurpose = reset ? "reset" : "setup",
            setupRequired = sa.MustChangePassword,
            retryAfterSeconds = InvitationPolicy.CooldownSeconds
        };
    }

    private async Task<object> SendSingleDatabaseAsync(
        long superAdminId, long actorId, string trace, bool reset, CancellationToken ct)
    {
        ValidateEmailConfiguration();
        SuperAdminAccountRow? sa;
        await using (var conn = await OpenMasterAsync(ct))
        {
            sa = await conn.QuerySingleOrDefaultAsync<SuperAdminAccountRow>(new CommandDefinition("""
                SELECT u.user_id AS SuperAdminId, u.full_name AS FullName, u.email AS Email,
                       u.status AS Status, u.must_change_password AS MustChangePassword
                FROM users u
                INNER JOIN user_roles ur ON ur.user_id = u.user_id AND ur.status = 1 AND ur.removed_at IS NULL
                INNER JOIN roles r ON r.role_id = ur.role_id AND r.status = 1 AND r.deleted_at IS NULL
                  AND UPPER(REPLACE(REPLACE(TRIM(r.role_code), ' ', '_'), '-', '_')) IN ('SUPER_ADMIN', 'SUPERADMIN')
                WHERE u.user_id = @superAdminId AND u.deleted_at IS NULL
                LIMIT 1;
                """, new { superAdminId }, cancellationToken: ct));
        }

        if (sa is null)
            throw new UserAccountRequestException(404, "USER_ACCOUNT_NOT_FOUND", "No non-deleted Super Admin account exists for this ID.", superAdminId);
        if (sa.Status != 1 || string.IsNullOrWhiteSpace(sa.Email))
            throw new UserAccountRequestException(409, "USER_NOT_ELIGIBLE_FOR_SETUP_EMAIL", "The Super Admin account must be active and have a valid email address.", superAdminId);
        if (!reset && !sa.MustChangePassword)
            throw new UserAccountRequestException(409, "INITIAL_SETUP_ALREADY_COMPLETED", "Initial setup is complete. Use password reset for a password reset link.", superAdminId);

        var accountInvitations = http.HttpContext?.RequestServices.GetRequiredService<AccountInvitationService>()
            ?? throw new InvalidOperationException("AccountInvitationService is not available in the current request scope.");
        await accountInvitations.SendAsync(superAdminId, "Super Admin", reset);

        logger.LogInformation("Super Admin single-DB registration email sent. CorrelationId={CorrelationId}, SuperAdminId={SuperAdminId}, ActorId={ActorId}",
            trace, superAdminId, actorId);

        return new
        {
            userId = superAdminId,
            superAdminId,
            email = sa.Email.Trim(),
            userType = "SUPER_ADMIN",
            accountSaved = true,
            emailStatus = "SENT",
            invitationStatus = "sent",
            smtpAccepted = true,
            smtpAcceptanceStatus = "Confirmed",
            inboxDelivery = "Unverified",
            linkPurpose = reset ? "reset" : "setup",
            setupRequired = sa.MustChangePassword,
            retryAfterSeconds = InvitationPolicy.CooldownSeconds
        };
    }

    public async Task<(bool Matched, bool Success, string Message)> TryRedeemAsync(
        string email, string hash, string password, DateTime now, string trace)
    {
        if (!multiTenancyOptions.Value.Enabled)
            return (false, false, "");

        await using var conn = await OpenMasterAsync();
        await using var tx = await conn.BeginTransactionAsync();

        var sa = await conn.QuerySingleOrDefaultAsync<SuperAdminAccountRow>(new CommandDefinition("""
            SELECT super_admin_id AS SuperAdminId, full_name AS FullName, email AS Email,
                   status AS Status, must_change_password AS MustChangePassword
            FROM super_admins
            WHERE LOWER(email) = LOWER(@email) AND deleted_at IS NULL
            FOR UPDATE;
            """, new { email }, tx));
        if (sa is null)
            return (false, false, "");
        if (sa.Status != 1)
            return (true, false, "Setup link is invalid or expired.");

        var purpose = await conn.QuerySingleOrDefaultAsync<string>(new CommandDefinition("""
            SELECT purpose
            FROM super_admin_invitations
            WHERE super_admin_id = @id AND token_hash = @hash
              AND delivery_status = 'sent' AND consumed_at IS NULL AND expires_at > @now
              AND LOWER(recipient_email) = LOWER(@email)
            FOR UPDATE;
            """, new { id = sa.SuperAdminId, hash, now, email }, tx));

        if (purpose is null || (purpose == "setup" && !sa.MustChangePassword))
            return (true, false, "Setup link is invalid, expired, undelivered or already used.");

        var changed = await conn.ExecuteAsync(new CommandDefinition("""
            UPDATE super_admin_invitations
            SET consumed_at = @now
            WHERE super_admin_id = @id AND token_hash = @hash
              AND delivery_status = 'sent' AND consumed_at IS NULL AND expires_at > @now;
            """, new { id = sa.SuperAdminId, hash, now }, tx));
        if (changed != 1)
            return (true, false, "Setup link is no longer valid.");

        var passwordHash = BCrypt.Net.BCrypt.HashPassword(password, 12);
        await conn.ExecuteAsync(new CommandDefinition("""
            UPDATE super_admins
            SET password_hash = @passwordHash,
                must_change_password = 0,
                access_version = access_version + 1,
                updated_at = UTC_TIMESTAMP()
            WHERE super_admin_id = @id;
            """, new { passwordHash, id = sa.SuperAdminId }, tx));

        await conn.ExecuteAsync(new CommandDefinition("""
            UPDATE master_refresh_tokens
            SET revoked_at = @now
            WHERE super_admin_id = @id AND revoked_at IS NULL;
            """, new { now, id = sa.SuperAdminId }, tx));

        await tx.CommitAsync();
        logger.LogInformation("Super Admin account setup completed. SuperAdminId={SuperAdminId}, CorrelationId={CorrelationId}", sa.SuperAdminId, trace);
        return (true, true, "Password set successfully. Sign in using your email.");
    }

    private async Task<bool> FinishDeliveryAsync(InvitationAccount account, string hash, bool accepted, string? errorCode, CancellationToken ct)
    {
        try
        {
            await using var conn = await OpenMasterAsync(ct);
            await using var tx = await conn.BeginTransactionAsync(ct);
            var now = clock.GetUtcNow().UtcDateTime;
            var changed = accepted
                ? await conn.ExecuteAsync(new CommandDefinition("""
                    UPDATE super_admin_invitations i
                    JOIN super_admins sa ON sa.super_admin_id = i.super_admin_id
                    SET i.delivery_status = 'sent', i.smtp_accepted_at = @now, i.delivery_error_code = NULL
                    WHERE i.super_admin_id = @id AND i.token_hash = @hash AND i.delivery_status = 'sending'
                      AND i.consumed_at IS NULL AND i.expires_at > @now
                      AND sa.status = 1 AND sa.deleted_at IS NULL
                      AND LOWER(sa.email) = LOWER(@email) AND LOWER(i.recipient_email) = LOWER(@email);
                    """, new { id = account.UserId, hash, now, email = account.Email }, tx, cancellationToken: ct))
                : await conn.ExecuteAsync(new CommandDefinition("""
                    UPDATE super_admin_invitations
                    SET delivery_status = 'failed', delivery_error_code = @errorCode,
                        expires_at = @now, consumed_at = @now
                    WHERE super_admin_id = @id AND token_hash = @hash AND consumed_at IS NULL;
                    """, new { id = account.UserId, hash, now, errorCode }, tx, cancellationToken: ct));
            await tx.CommitAsync(ct);
            return changed == 1;
        }
        catch (Exception ex)
        {
            logger.LogError("Super Admin invitation delivery state write failed. SuperAdminId={SuperAdminId}, ErrorType={ErrorType}", account.UserId, ex.GetType().Name);
            return false;
        }
    }

    private void ValidateEmailConfiguration()
    {
        var origin = PasswordSetupUrl.Resolve(config, environment);
        SmtpConfiguration.Validate(smtpOptions.Value);
        _ = AccountInvitationEmail.Build(new(0, null, ""), "", config, environment, origin, false, smtpOptions.Value.FromEmail);
    }

    private static SuperAdminInvitationItem MapItem(SuperAdminRow row, DateTime now)
    {
        var accountStatus = row.Status != 1 ? "Suspended" : row.MustChangePassword ? "Pending Invitation" : "Active";
        var invitationStatus = string.IsNullOrWhiteSpace(row.Email) || row.Status != 1 ? "Unavailable"
            : !row.MustChangePassword ? "Accepted"
            : row.InvitationId is null || row.Purpose != "setup" || row.DeliveryStatus == "pending" ? "Not Created"
            : row.DeliveryStatus == "sending" && row.IssuedAt > now.AddSeconds(-InvitationPolicy.SendingLeaseSeconds) ? "Sending"
            : row.DeliveryStatus is "failed" or "sending" ? "Email Failed"
            : row.ConsumedAt.HasValue || row.ExpiresAt <= now ? "Expired" : "Pending Invitation";
        var emailStatus = row.DeliveryStatus == "sent" && row.SmtpAcceptedAt.HasValue ? "Accepted"
            : row.DeliveryStatus == "failed" ? "Failed"
            : invitationStatus == "Sending" ? "Sending"
            : row.InvitationId is null ? "Not Sent" : "Unknown";
        var retryAfter = row.IssuedAt.HasValue && row.DeliveryStatus != "pending"
            ? InvitationPolicy.RetryAfter(row.IssuedAt.Value, row.DeliveryStatus ?? "", now)
            : 0;
        var canResend = row.Status == 1 && !string.IsNullOrWhiteSpace(row.Email) && row.MustChangePassword
            && invitationStatus is "Pending Invitation" or "Expired" or "Email Failed" or "Not Created"
            && retryAfter == 0;

        return new SuperAdminInvitationItem(
            row.SuperAdminId,
            row.SuperAdminId,
            row.EmployeeUserId,
            row.FullName,
            row.Email ?? "",
            row.Mobile,
            row.Status,
            row.MustChangePassword,
            Utc(row.LastLoginAt),
            Utc(row.CreatedAt) ?? now,
            accountStatus,
            invitationStatus,
            emailStatus,
            Utc(row.LastEmailAttempt),
            Utc(row.ExpiresAt),
            row.AttemptCount,
            retryAfter,
            canResend,
            row.DeliveryErrorCode,
            row.CorrelationId);
    }

    private static DateTime? Utc(DateTime? value) =>
        value.HasValue ? DateTime.SpecifyKind(value.Value, DateTimeKind.Utc) : null;

    private sealed class SuperAdminAccountRow
    {
        public long SuperAdminId { get; set; }
        public string FullName { get; set; } = "";
        public string Email { get; set; } = "";
        public int Status { get; set; }
        public bool MustChangePassword { get; set; }
    }

    private sealed class ReservationRow
    {
        public string Status { get; set; } = "";
        public DateTime CreatedAt { get; set; }
    }

    private sealed class SuperAdminRow
    {
        public long SuperAdminId { get; set; }
        public string? EmployeeUserId { get; set; }
        public string FullName { get; set; } = "";
        public string? Email { get; set; }
        public string? Mobile { get; set; }
        public int Status { get; set; }
        public bool MustChangePassword { get; set; }
        public DateTime? LastLoginAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public long? InvitationId { get; set; }
        public string? Purpose { get; set; }
        public string? DeliveryStatus { get; set; }
        public DateTime? IssuedAt { get; set; }
        public DateTime? LastEmailAttempt { get; set; }
        public DateTime? ExpiresAt { get; set; }
        public DateTime? ConsumedAt { get; set; }
        public DateTime? SmtpAcceptedAt { get; set; }
        public int AttemptCount { get; set; }
        public string? DeliveryErrorCode { get; set; }
        public string? CorrelationId { get; set; }
    }
}
