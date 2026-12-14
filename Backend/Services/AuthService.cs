using BCrypt.Net;
using BTech.DTOs;
using BTech.DTOs.ForgotPassword;
using BTech.Models;
using BTech.Repositories.Interfaces;
using BTech.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using System;
using System.Security.Cryptography;
using System.Threading.Tasks;

namespace BTech.Services
{
    public class AuthService : IAuthService
    {
        private readonly BTech.UserAccess.UserAccessService _access;
        private readonly IUserRepository _userRepository;
        private readonly IEmployeeProfileRepository _employeeProfileRepository;
        private readonly IUserRoleRepository _userRoleRepository;
        private readonly ILoginAuditRepository _loginAuditRepository;
        private readonly IJwtService _jwtService;
        private readonly IRefreshTokenRepository _refreshTokenRepository;
        private readonly IOtpVerificationRepository _otpVerificationRepository;
        private readonly IEmailService _emailService;
        private readonly BTech.MultiTenancy.ITenantContext _tenantContext;
        private readonly BTech.MultiTenancy.ITenantCatalogService _catalogService;
        private readonly BTech.MultiTenancy.IMasterConnectionFactory _masterFactory;
        private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
        private readonly BTech.Data.ApplicationDbContext _dbContext;
        private readonly UserRoleManagement.API.Data.AppDbContext _appDbContext;
        private readonly BTech.MultiTenancy.MultiTenancySettings _multiTenancy;

        public AuthService(
            BTech.UserAccess.UserAccessService access,
            IUserRepository userRepository,
            IEmployeeProfileRepository employeeProfileRepository,
            IUserRoleRepository userRoleRepository,
            ILoginAuditRepository loginAuditRepository,
            IRefreshTokenRepository refreshTokenRepository,
            IJwtService jwtService,
            IOtpVerificationRepository otpVerificationRepository,
            IEmailService emailService,
            BTech.MultiTenancy.ITenantContext tenantContext,
            BTech.MultiTenancy.ITenantCatalogService catalogService,
            BTech.MultiTenancy.IMasterConnectionFactory masterFactory,
            BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
            BTech.Data.ApplicationDbContext dbContext,
            UserRoleManagement.API.Data.AppDbContext appDbContext,
            Microsoft.Extensions.Options.IOptions<BTech.MultiTenancy.MultiTenancySettings> multiTenancyOptions)
        {
            _access = access;
            _userRepository = userRepository;
            _employeeProfileRepository = employeeProfileRepository;
            _userRoleRepository = userRoleRepository;
            _loginAuditRepository = loginAuditRepository;
            _refreshTokenRepository = refreshTokenRepository;
            _jwtService = jwtService;
            _otpVerificationRepository = otpVerificationRepository;
            _emailService = emailService;
            _tenantContext = tenantContext;
            _catalogService = catalogService;
            _masterFactory = masterFactory;
            _tenantConnections = tenantConnections;
            _dbContext = dbContext;
            _appDbContext = appDbContext;
            _multiTenancy = multiTenancyOptions.Value;
        }

        private void ApplyTenantToDbContexts(BTech.MultiTenancy.TenantInfo tenant)
        {
            _tenantContext.SetTenant(tenant);
            var connStr = _tenantConnections.GetConnectionString();
            _dbContext.Database.SetConnectionString(connStr);
            _appDbContext.Database.SetConnectionString(connStr);
        }

        public async Task<(bool Success, string Message, LoginResponseDto? Data)>
            LoginAsync(
                LoginRequestDto request,
                string? ipAddress,
                string? userAgent)
        {
            var identifier = request.LoginId.Trim();

            if (_multiTenancy.Enabled && !_tenantContext.IsResolved)
            {
                if (!request.CollegeId.HasValue && await _catalogService.IsSuperAdminIdentifierAsync(identifier))
                {
                    return await LoginSuperAdminAsync(identifier, request, ipAddress, userAgent);
                }

                var directoryMatches = await _catalogService.LookupUserTenantsAsync(identifier);
                if (directoryMatches.Count == 0)
                {
                    await CreateMasterAuditAsync(null, request.CollegeId, identifier, "FAILED", "User not found in tenant directory", ipAddress, userAgent);
                    return (false, "Invalid login credentials.", null);
                }

                BTech.MultiTenancy.UserTenantDirectoryEntry? chosen;
                if (request.CollegeId.HasValue)
                {
                    chosen = directoryMatches.FirstOrDefault(m => m.CollegeId == request.CollegeId.Value);
                    if (chosen is null)
                    {
                        await CreateMasterAuditAsync(null, request.CollegeId, identifier, "FAILED", "User not found in selected college", ipAddress, userAgent);
                        return (false, "Invalid login credentials.", null);
                    }
                }
                else if (directoryMatches.Count > 1)
                {
                    return (false, "Multiple college accounts found for this email/ID. Please select your college.", null);
                }
                else
                {
                    chosen = directoryMatches[0];
                }

                if (!string.Equals(chosen.TenantStatus, "ACTIVE", StringComparison.OrdinalIgnoreCase))
                {
                    await CreateMasterAuditAsync(null, chosen.CollegeId, identifier, "FAILED", $"Tenant status is {chosen.TenantStatus}", ipAddress, userAgent);
                    return (false, "User account is inactive.", null);
                }

                var tenant = await _catalogService.GetTenantByCollegeIdAsync(chosen.CollegeId);
                if (tenant is null || !tenant.IsActive)
                {
                    return (false, "College tenant is inactive or not provisioned.", null);
                }

                ApplyTenantToDbContexts(tenant);
            }

            User? user;
            try
            {
                user = await _userRepository.FindByLoginIdentifierAsync(identifier);
            }
            catch (InvalidOperationException ex) when (ex.Message == "AMBIGUOUS_LOGIN_IDENTIFIER")
            {
                await CreateAuditAsync(null, identifier, "FAILED", "Ambiguous login identifier", ipAddress, userAgent);
                return (false, "Invalid login credentials.", null);
            }

            // User not found
            if (user == null)
            {
                await CreateAuditAsync(
                    null,
                    identifier,
                    "FAILED",
                    "User not found",
                    ipAddress,
                    userAgent);

                return (
                    false,
                    "Invalid login credentials.",
                    null);
            }

            // User inactive
            if (user.Status != 1 || user.DeletedAt != null)
            {
                await CreateAuditAsync(
                    user.user_id,
                    identifier,
                    "FAILED",
                    "User account is inactive.",
                    ipAddress,
                    userAgent);

                return (
                    false,
                    "User account is inactive.",
                    null);
            }

            // Password verification
            bool passwordValid;
            try
            {
                passwordValid = BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash);
            }
            catch (BCrypt.Net.SaltParseException)
            {
                // Legacy/demo hashes are malformed; fail closed without exposing hash details.
                passwordValid = false;
            }

            if (!passwordValid)
            {
                await CreateAuditAsync(
                    user.user_id,
                    identifier,
                    "FAILED",
                    "Invalid password",
                    ipAddress,
                    userAgent);

                return (
                    false,
                    "Invalid login credentials.",
                    null);
            }

            // Get user roles
            var roles =
                await _userRoleRepository
                    .GetRoleCodesByUserIdAsync(user.user_id);

            if (roles.Count == 0)
            {
                await CreateAuditAsync(
                    user.user_id,
                    identifier,
                    "FAILED",
                    "No active role assigned.",
                    ipAddress,
                    userAgent);

                return (
                    false,
                    "User does not have an active role.",
                    null);
            }

            if (roles.Any(r => r.Equals("STUDENT", StringComparison.OrdinalIgnoreCase)) && !user.college_id.HasValue)
            {
                await CreateAuditAsync(user.user_id, identifier, "FAILED", "Missing college mapping", ipAddress, userAgent);
                return (false, "Student account is not fully configured. Contact the college administrator.", null);
            }

            // Recompute from saved employee data rather than trusting a stale
            // completion cache. Student onboarding keeps its existing behavior.
            var usesEmployeeProfile = EmployeeProfileCompletion.AppliesTo(roles);
            var employeeProfile = usesEmployeeProfile
                ? await _employeeProfileRepository.GetByUserIdAsync(user.user_id)
                : null;
            if (usesEmployeeProfile)
            {
                user.ProfileCompleted = employeeProfile is { Status: 1 } &&
                    EmployeeProfileCompletion.IsComplete(
                        user.FullName, user.Email, user.Mobile, employeeProfile.HouseNumber, roles);
            }

            // Generate JWT Tokens
            var accessToken =
                _jwtService.GenerateToken(
                    user,
                    roles);

            var refreshToken =
                _jwtService.GenerateRefreshToken();

            var refreshTokenHash =
                _jwtService.HashRefreshToken(
                    refreshToken);

            var refreshTokenEntity =
                new RefreshToken
                {
                    UserId = user.user_id,
                    TokenHash = refreshTokenHash,
                    ExpiresAt =
                        DateTime.UtcNow.AddDays(
                            _jwtService.GetRefreshTokenExpiryDays()),
                    CreatedAt = DateTime.UtcNow,
                    CreatedByIp = ipAddress
                };

            await _refreshTokenRepository
                .CreateAsync(refreshTokenEntity);

            // Update last login
            await _userRepository
                .UpdateLastLoginAsync(user.user_id);

            // Login audit
            await CreateAuditAsync(
                user.user_id,
                identifier,
                "SUCCESS",
                null,
                ipAddress,
                userAgent);

            var accessTokenExpiresAt =
                DateTime.UtcNow.AddMinutes(
                    _jwtService.GetAccessTokenExpiryMinutes());

            var response = new LoginResponseDto
            {
                AccessToken = accessToken,
                RefreshToken = refreshToken,
                ExpiresIn =
                    _jwtService.GetAccessTokenExpiryMinutes() * 60,
                AccessTokenExpiresAt = accessTokenExpiresAt,
                UserId = user.user_id,
                CollegeId = user.college_id,
                EmployeeUserId = user.InternalIdentifier ? string.Empty : user.EmployeeUserId,
                ProfileCompleted = user.ProfileCompleted,
                AcademicYearRestricted = user.AcademicYearRestricted,
                AssignedAcademicYearIds = await _access.AssignedYears(user.user_id),
                FullName = user.FullName,
                Designation = employeeProfile is { Status: 1 } ? employeeProfile.Designation : null,
                Email = user.Email,
                Mobile = user.Mobile,
                Roles = roles.Select(role => role.Equals("STUDENT", StringComparison.OrdinalIgnoreCase) ? "Student" : role).ToList(),
                MustChangePassword = user.MustChangePassword,

                // ADDED - REMEMBER ME
                RememberMe = request.RememberMe
            };

            return (
                true,
                "Login successful.",
                response);
        }

        public async Task<(bool Success, string Message, RefreshTokenResponseDto? Data)>
            RefreshTokenAsync(
                string refreshToken,
                string? ipAddress)
        {
            if (string.IsNullOrWhiteSpace(refreshToken))
            {
                return (
                    false,
                    "Refresh token is required.",
                    null);
            }

            var tokenHash =
                _jwtService.HashRefreshToken(
                    refreshToken);

            if (_multiTenancy.Enabled && !_tenantContext.IsResolved)
            {
                var masterRefresh = await TryRefreshSuperAdminAsync(tokenHash, ipAddress);
                if (masterRefresh.HasValue)
                {
                    return masterRefresh.Value;
                }

                var resolvedTenant = await ResolveTenantForRefreshTokenAsync(tokenHash);
                if (resolvedTenant is null)
                {
                    return (false, "Invalid refresh token.", null);
                }
                ApplyTenantToDbContexts(resolvedTenant);
            }

            var storedToken =
                await _refreshTokenRepository
                    .GetByTokenHashAsync(tokenHash);

            if (storedToken == null)
            {
                return (
                    false,
                    "Invalid refresh token.",
                    null);
            }

            // Already revoked
            if (storedToken.RevokedAt != null)
            {
                return (
                    false,
                    "Refresh token has been revoked.",
                    null);
            }

            // Expired
            if (storedToken.ExpiresAt <= DateTime.UtcNow)
            {
                return (
                    false,
                    "Refresh token has expired.",
                    null);
            }

            // Get user
            var user =
                await _userRepository
                    .GetByIdAsync(
                        storedToken.UserId);

            if (user == null ||
                user.Status != 1 ||
                user.DeletedAt != null)
            {
                return (
                    false,
                    "User account is inactive.",
                    null);
            }

            // First-login temporary credentials cannot be renewed into a new session.
            if (user.MustChangePassword)
            {
                return (false, "Password change is required before refreshing tokens.", null);
            }

            // Get current roles
            var roles =
                await _userRoleRepository
                    .GetRoleCodesByUserIdAsync(
                        user.user_id);

            if (roles.Count == 0)
            {
                return (
                    false,
                    "User does not have an active role.",
                    null);
            }

            // Generate NEW access token
            var newAccessToken =
                _jwtService.GenerateToken(
                    user,
                    roles);

            // Generate NEW refresh token
            var newRefreshToken =
                _jwtService.GenerateRefreshToken();

            var newRefreshTokenHash =
                _jwtService.HashRefreshToken(
                    newRefreshToken);

            // Revoke old refresh token
            await _refreshTokenRepository
                .RevokeAsync(
                    storedToken,
                    newRefreshTokenHash);

            // Store new refresh token
            var newRefreshTokenEntity =
                new RefreshToken
                {
                    UserId = user.user_id,
                    TokenHash = newRefreshTokenHash,
                    ExpiresAt =
                        DateTime.UtcNow.AddDays(
                            _jwtService.GetRefreshTokenExpiryDays()),
                    CreatedAt = DateTime.UtcNow,
                    CreatedByIp = ipAddress
                };

            await _refreshTokenRepository
                .CreateAsync(newRefreshTokenEntity);

            var expiresAt =
                DateTime.UtcNow.AddMinutes(
                    _jwtService.GetAccessTokenExpiryMinutes());

            return (
                true,
                "Token refreshed successfully.",
                new RefreshTokenResponseDto
                {
                    AccessToken = newAccessToken,
                    RefreshToken = newRefreshToken,
                    ExpiresIn =
                        _jwtService.GetAccessTokenExpiryMinutes() * 60,
                    AccessTokenExpiresAt = expiresAt
                });
        }

        public async Task<(bool Success, string Message, ForgotPasswordResponseDto? Data)>
            ForgotPasswordAsync(
                ForgotPasswordRequestDto request,
                string? ipAddress,
                string? userAgent)
        {
            const string purpose = "PASSWORD_RESET";
            const string responseMessage = "If an account matches the provided email, a verification code will be emailed.";
            var identifier = request.Identifier.Trim();

            if (_multiTenancy.Enabled && !_tenantContext.IsResolved)
            {
                var matches = await _catalogService.LookupUserTenantsAsync(identifier);
                if (matches.Count == 1 && string.Equals(matches[0].TenantStatus, "ACTIVE", StringComparison.OrdinalIgnoreCase))
                {
                    var tenant = await _catalogService.GetTenantByCollegeIdAsync(matches[0].CollegeId);
                    if (tenant is not null)
                    {
                        ApplyTenantToDbContexts(tenant);
                    }
                }

                if (!_tenantContext.IsResolved)
                {
                    await CreateMasterAuditAsync(null, null, identifier, "FAILED",
                        "Forgot password requested for non-existent or ambiguous tenant user", ipAddress, userAgent);
                    return (true, responseMessage, new ForgotPasswordResponseDto { Success = true, Message = responseMessage });
                }
            }

            User? user;
            try
            {
                user = await _userRepository.FindByLoginIdentifierAsync(identifier);
            }
            catch (InvalidOperationException ex) when (ex.Message == "AMBIGUOUS_LOGIN_IDENTIFIER")
            {
                user = null;
            }

            var response = new ForgotPasswordResponseDto { Success = true, Message = responseMessage };
            if (user == null || !string.Equals(user.Email?.Trim(), identifier, StringComparison.OrdinalIgnoreCase))
            {
                await CreateAuditAsync(null, identifier, "FAILED",
                    "Forgot password requested for non-existent user", ipAddress, userAgent);
                return (true, responseMessage, response);
            }

            if (user.Status != 1 || user.DeletedAt != null)
            {
                await CreateAuditAsync(user.user_id, identifier, "FAILED",
                    "Forgot password requested for inactive user", ipAddress, userAgent);
                return (true, responseMessage, response);
            }

            var destination = user.Email!.Trim();
            await _otpVerificationRepository.InvalidatePreviousOtpsAsync(destination, purpose);

            var plainOtp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var now = DateTime.UtcNow;
            var otpRecord = new OtpVerification
            {
                UserId = user.user_id,
                Identifier = destination,
                OtpHash = BCrypt.Net.BCrypt.HashPassword(plainOtp),
                OtpType = purpose,
                DeliveryMethod = "EMAIL",
                ExpiresAt = now.AddMinutes(OtpVerification.PasswordResetExpiryMinutes),
                Attempts = 0,
                MaxAttempts = 5,
                Status = 1,
                CreatedAt = now
            };

            await _otpVerificationRepository.CreateOtpAsync(otpRecord);

            try
            {
                await _emailService.SendOtpEmailAsync(destination, plainOtp, purpose);
            }
            catch (Exception)
            {
                await _otpVerificationRepository.InvalidateOtpAsync(otpRecord);
                await CreateAuditAsync(user.user_id, identifier, "FAILED",
                    "Password reset OTP email delivery failed", ipAddress, userAgent);
                return (false, "Unable to send the verification code. Please try again shortly.", null);
            }

            await CreateAuditAsync(user.user_id, identifier, "SUCCESS",
                "Password reset OTP generated", ipAddress, userAgent);
            return (true, responseMessage, response);
        }

        private async Task CreateAuditAsync(
            long? userId,
            string identifier,
            string status,
            string? failureReason,
            string? ipAddress,
            string? userAgent)
        {
            var audit = new LoginAudit
            {
                UserId = userId,
                LoginIdentifier = identifier,
                EventType = "LOGIN",
                LoginStatus = status,
                IpAddress = ipAddress,
                UserAgent = userAgent,
                FailureReason = failureReason,
                LoginAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            };

            await _loginAuditRepository
                .CreateAsync(audit);
        }

        private async Task<(bool Success, string Message, LoginResponseDto? Data)> LoginSuperAdminAsync(
            string identifier,
            LoginRequestDto request,
            string? ipAddress,
            string? userAgent)
        {
            await using var masterConn = await _masterFactory.OpenConnectionAsync();
            var sa = await Dapper.SqlMapper.QueryFirstOrDefaultAsync<SuperAdminRow>(
                masterConn,
                """
                SELECT
                    super_admin_id AS SuperAdminId,
                    employee_user_id AS EmployeeUserId,
                    full_name AS FullName,
                    email AS Email,
                    mobile AS Mobile,
                    password_hash AS PasswordHash,
                    must_change_password AS MustChangePassword,
                    access_version AS AccessVersion,
                    status AS Status,
                    deleted_at AS DeletedAt
                FROM super_admins
                WHERE deleted_at IS NULL
                  AND (
                        (email IS NOT NULL AND LOWER(email) = LOWER(@Identifier))
                     OR (employee_user_id IS NOT NULL AND employee_user_id = @Identifier)
                     OR (mobile IS NOT NULL AND mobile = @Identifier)
                  )
                LIMIT 1;
                """,
                new { Identifier = identifier });

            if (sa is null)
            {
                await CreateMasterAuditAsync(null, null, identifier, "FAILED", "SuperAdmin not found", ipAddress, userAgent);
                return (false, "Invalid login credentials.", null);
            }

            if (sa.Status != 1 || sa.DeletedAt != null)
            {
                await CreateMasterAuditAsync(sa.SuperAdminId, null, identifier, "FAILED", "SuperAdmin account inactive", ipAddress, userAgent);
                return (false, "User account is inactive.", null);
            }

            bool passwordValid;
            try
            {
                passwordValid = BCrypt.Net.BCrypt.Verify(request.Password, sa.PasswordHash);
            }
            catch (BCrypt.Net.SaltParseException)
            {
                passwordValid = false;
            }

            if (!passwordValid)
            {
                await CreateMasterAuditAsync(sa.SuperAdminId, null, identifier, "FAILED", "Invalid SuperAdmin password", ipAddress, userAgent);
                return (false, "Invalid login credentials.", null);
            }

            var saUser = new User
            {
                user_id = sa.SuperAdminId,
                college_id = null,
                EmployeeUserId = sa.EmployeeUserId ?? string.Empty,
                InternalIdentifier = string.IsNullOrWhiteSpace(sa.EmployeeUserId),
                FullName = sa.FullName,
                Email = sa.Email,
                Mobile = sa.Mobile ?? string.Empty,
                MustChangePassword = sa.MustChangePassword,
                AccessVersion = sa.AccessVersion,
                ProfileCompleted = true,
                AcademicYearRestricted = false
            };

            var roles = new List<string> { "SUPER_ADMIN" };
            var accessToken = _jwtService.GenerateToken(saUser, roles);
            var refreshToken = _jwtService.GenerateRefreshToken();
            var refreshTokenHash = _jwtService.HashRefreshToken(refreshToken);

            await Dapper.SqlMapper.ExecuteAsync(
                masterConn,
                """
                INSERT INTO master_refresh_tokens (super_admin_id, token_hash, expires_at, created_at, created_by_ip)
                VALUES (@SuperAdminId, @TokenHash, @ExpiresAt, UTC_TIMESTAMP(), @Ip);

                UPDATE super_admins SET last_login_at = UTC_TIMESTAMP() WHERE super_admin_id = @SuperAdminId;
                """,
                new
                {
                    sa.SuperAdminId,
                    TokenHash = refreshTokenHash,
                    ExpiresAt = DateTime.UtcNow.AddDays(_jwtService.GetRefreshTokenExpiryDays()),
                    Ip = ipAddress
                });

            await CreateMasterAuditAsync(sa.SuperAdminId, null, identifier, "SUCCESS", null, ipAddress, userAgent);

            var response = new LoginResponseDto
            {
                AccessToken = accessToken,
                RefreshToken = refreshToken,
                ExpiresIn = _jwtService.GetAccessTokenExpiryMinutes() * 60,
                AccessTokenExpiresAt = DateTime.UtcNow.AddMinutes(_jwtService.GetAccessTokenExpiryMinutes()),
                UserId = sa.SuperAdminId,
                CollegeId = null,
                EmployeeUserId = saUser.EmployeeUserId,
                ProfileCompleted = true,
                AcademicYearRestricted = false,
                AssignedAcademicYearIds = Array.Empty<long>(),
                FullName = sa.FullName,
                Designation = "Platform Super Admin",
                Email = sa.Email,
                Mobile = sa.Mobile ?? string.Empty,
                Roles = roles,
                MustChangePassword = sa.MustChangePassword,
                RememberMe = request.RememberMe
            };

            return (true, "Login successful.", response);
        }

        private async Task<(bool Success, string Message, RefreshTokenResponseDto? Data)?> TryRefreshSuperAdminAsync(
            string tokenHash,
            string? ipAddress)
        {
            await using var masterConn = await _masterFactory.OpenConnectionAsync();
            var row = await Dapper.SqlMapper.QueryFirstOrDefaultAsync<MasterRefreshRow>(
                masterConn,
                """
                SELECT
                    rt.id AS Id,
                    rt.super_admin_id AS SuperAdminId,
                    rt.expires_at AS ExpiresAt,
                    rt.revoked_at AS RevokedAt,
                    sa.employee_user_id AS EmployeeUserId,
                    sa.full_name AS FullName,
                    sa.email AS Email,
                    sa.mobile AS Mobile,
                    sa.must_change_password AS MustChangePassword,
                    sa.access_version AS AccessVersion,
                    sa.status AS Status,
                    sa.deleted_at AS DeletedAt
                FROM master_refresh_tokens rt
                INNER JOIN super_admins sa ON sa.super_admin_id = rt.super_admin_id
                WHERE rt.token_hash = @TokenHash
                LIMIT 1;
                """,
                new { TokenHash = tokenHash });

            if (row is null)
            {
                return null;
            }

            if (row.RevokedAt != null)
            {
                return (false, "Refresh token has been revoked.", null);
            }

            if (row.ExpiresAt <= DateTime.UtcNow)
            {
                return (false, "Refresh token has expired.", null);
            }

            if (row.Status != 1 || row.DeletedAt != null)
            {
                return (false, "User account is inactive.", null);
            }

            if (row.MustChangePassword)
            {
                return (false, "Password change is required before refreshing tokens.", null);
            }

            var saUser = new User
            {
                user_id = row.SuperAdminId,
                college_id = null,
                EmployeeUserId = row.EmployeeUserId ?? string.Empty,
                InternalIdentifier = string.IsNullOrWhiteSpace(row.EmployeeUserId),
                FullName = row.FullName,
                Email = row.Email,
                Mobile = row.Mobile ?? string.Empty,
                MustChangePassword = row.MustChangePassword,
                AccessVersion = row.AccessVersion,
                ProfileCompleted = true
            };

            var roles = new List<string> { "SUPER_ADMIN" };
            var newAccessToken = _jwtService.GenerateToken(saUser, roles);
            var newRefreshToken = _jwtService.GenerateRefreshToken();
            var newHash = _jwtService.HashRefreshToken(newRefreshToken);

            await Dapper.SqlMapper.ExecuteAsync(
                masterConn,
                """
                UPDATE master_refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE id = @Id;
                INSERT INTO master_refresh_tokens (super_admin_id, token_hash, expires_at, created_at, created_by_ip)
                VALUES (@SuperAdminId, @NewHash, @ExpiresAt, UTC_TIMESTAMP(), @Ip);
                """,
                new
                {
                    row.Id,
                    row.SuperAdminId,
                    NewHash = newHash,
                    ExpiresAt = DateTime.UtcNow.AddDays(_jwtService.GetRefreshTokenExpiryDays()),
                    Ip = ipAddress
                });

            return (true, "Token refreshed successfully.", new RefreshTokenResponseDto
            {
                AccessToken = newAccessToken,
                RefreshToken = newRefreshToken,
                ExpiresIn = _jwtService.GetAccessTokenExpiryMinutes() * 60,
                AccessTokenExpiresAt = DateTime.UtcNow.AddMinutes(_jwtService.GetAccessTokenExpiryMinutes())
            });
        }

        private async Task<BTech.MultiTenancy.TenantInfo?> ResolveTenantForRefreshTokenAsync(string tokenHash)
        {
            var tenants = await _catalogService.GetAllActiveTenantsAsync();
            foreach (var tenant in tenants)
            {
                try
                {
                    var connStr = _masterFactory.BuildDatabaseConnectionString(tenant.DatabaseName, tenant.DatabaseHost, tenant.DatabasePort, 5);
                    await using var conn = new MySqlConnector.MySqlConnection(connStr);
                    await conn.OpenAsync();
                    var found = await Dapper.SqlMapper.ExecuteScalarAsync<int>(
                        conn,
                        "SELECT COUNT(*) FROM refresh_tokens WHERE token_hash = @TokenHash LIMIT 1;",
                        new { TokenHash = tokenHash });
                    if (found > 0)
                    {
                        return tenant;
                    }
                }
                catch
                {
                    // Skip unreachable tenant DBs during lookup
                }
            }

            return null;
        }

        private async Task CreateMasterAuditAsync(
            long? superAdminId,
            long? collegeId,
            string identifier,
            string status,
            string? failureReason,
            string? ipAddress,
            string? userAgent)
        {
            try
            {
                await using var masterConn = await _masterFactory.OpenConnectionAsync();
                await Dapper.SqlMapper.ExecuteAsync(
                    masterConn,
                    """
                    INSERT INTO master_login_audits
                        (super_admin_id, college_id, login_identifier, status, failure_reason, ip_address, user_agent, created_at)
                    VALUES
                        (@SuperAdminId, @CollegeId, @Identifier, @Status, @FailureReason, @Ip, @UserAgent, UTC_TIMESTAMP());
                    """,
                    new
                    {
                        SuperAdminId = superAdminId,
                        CollegeId = collegeId,
                        Identifier = identifier,
                        Status = status,
                        FailureReason = failureReason,
                        Ip = ipAddress,
                        UserAgent = userAgent
                    });
            }
            catch
            {
                // Master audit logging should not fail auth response
            }
        }

        private sealed class SuperAdminRow
        {
            public long SuperAdminId { get; set; }
            public string? EmployeeUserId { get; set; }
            public string FullName { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public string? Mobile { get; set; }
            public string PasswordHash { get; set; } = string.Empty;
            public bool MustChangePassword { get; set; }
            public int AccessVersion { get; set; }
            public int Status { get; set; }
            public DateTime? DeletedAt { get; set; }
        }

        private sealed class MasterRefreshRow
        {
            public long Id { get; set; }
            public long SuperAdminId { get; set; }
            public DateTime ExpiresAt { get; set; }
            public DateTime? RevokedAt { get; set; }
            public string? EmployeeUserId { get; set; }
            public string FullName { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public string? Mobile { get; set; }
            public bool MustChangePassword { get; set; }
            public int AccessVersion { get; set; }
            public int Status { get; set; }
            public DateTime? DeletedAt { get; set; }
        }
    }
}
