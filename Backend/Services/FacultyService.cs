using System.Data;
using BTech.Data;
using BTech.DTOs.Faculty;
using BTech.Services.Interfaces;
using BTech.Services.Invitations;
using BTech.Repositories.Interfaces;
using Dapper;
using Microsoft.EntityFrameworkCore;

namespace BTech.Services
{
    public class FacultyService : IFacultyService
    {
        private readonly ApplicationDbContext _context;
        private readonly IFacultyRepository _facultyRepository;

        public FacultyService(ApplicationDbContext context, IFacultyRepository facultyRepository)
        {
            _context = context;
            _facultyRepository = facultyRepository;
        }

        public async Task<bool> UpdateFacultyAsync(
            long userId,
            FacultyUpdateDto request,
            string? updatedBy)
        {
            // 1. Faculty/User exists check
            var user = await _context.Users
                .FirstOrDefaultAsync(u =>
                    u.user_id == userId &&
                    u.DeletedAt == null);

            if (user == null)
                throw new Exception("Faculty not found.");

            // 2. Required validation
            if (string.IsNullOrWhiteSpace(request.FirstName))
                throw new Exception("First name is required.");

            if (string.IsNullOrWhiteSpace(request.Email))
                throw new Exception("Email is required.");

            if (string.IsNullOrWhiteSpace(request.PhoneNumber))
                throw new Exception("Phone number is required.");

            // 3. Duplicate Email check
            var emailExists = await _context.Users
                .AnyAsync(u =>
                    u.Email == request.Email &&
                    u.user_id != userId &&
                    u.DeletedAt == null);

            if (emailExists)
                throw new Exception("Email already exists.");

            // 4. Duplicate Mobile check
            var phoneExists = await _context.Users
                .AnyAsync(u =>
                    u.Mobile == request.PhoneNumber &&
                    u.user_id != userId &&
                    u.DeletedAt == null);

            if (phoneExists)
                throw new Exception("Phone number already exists.");

            // 5. Department validation
            var departmentExists = await _context.Departments
                .AnyAsync(d => d.DepartmentId == request.DepartmentId);

            if (!departmentExists)
                throw new Exception("Invalid department.");

            // 6. Update User
            user.FullName = $"{request.FirstName} {request.LastName}".Trim();
            user.Email = request.Email;
            user.Mobile = request.PhoneNumber;
            user.Status = (byte)request.Status;
            user.UpdatedAt = DateTime.UtcNow;

            if (long.TryParse(updatedBy, out var updatedById))
            {
                user.UpdatedBy = updatedById;
            }

            // 7. Find Employee Profile
            var profile = await _context.EmployeeProfiles
                .FirstOrDefaultAsync(e => e.UserId == userId);

            if (profile == null)
                throw new Exception("Faculty profile not found.");

            // 8. Update Employee Profile
            profile.DepartmentId = request.DepartmentId;
            profile.Designation = request.Designation;
            profile.Qualification = request.Qualification;
            profile.UpdatedAt = DateTime.UtcNow;

            if (long.TryParse(updatedBy, out var profileUpdatedById))
            {
                profile.UpdatedBy = profileUpdatedById;
            }

            await _context.SaveChangesAsync();

            return true;
        }

        public async Task<FacultyDetailsResponseDto?>
    GetFacultyDetailsAsync(long facultyId)
        {
            if (facultyId <= 0)
                throw new ArgumentException("Invalid faculty ID.");

            var details = await _facultyRepository.GetFacultyDetailsAsync(facultyId);
            if (details is not null && details.UserId > 0)
            {
                var states = await LoadInvitationStatesAsync(new[] { details.UserId });
                if (states.TryGetValue(details.UserId, out var state))
                {
                    details.MustChangePassword = state.MustChangePassword;
                    details.AccountStatus = state.Computed.AccountStatus;
                    details.InvitationStatus = state.Computed.InvitationStatus;
                    details.EmailStatus = state.Computed.EmailStatus;
                    details.LastEmailAttempt = state.Computed.LastEmailAttempt;
                    details.ExpiresAt = state.Computed.ExpiresAt;
                    details.AttemptCount = state.Computed.AttemptCount;
                    details.RetryAfterSeconds = state.Computed.RetryAfterSeconds;
                    details.CanResendRegistrationEmail = state.Computed.CanResendRegistrationEmail;
                }
            }
            return details;
        }

        public async Task<FacultyListResponseDto>
    GetFacultyListAsync(
        FacultyListRequestDto request)
        {
            if (request.PageNumber < 1)
            {
                request.PageNumber = 1;
            }

            if (request.PageSize < 1)
            {
                request.PageSize = 20;
            }

            if (request.PageSize > 100)
            {
                request.PageSize = 100;
            }

            if (request.CollegeId.HasValue &&
                request.CollegeId <= 0)
            {
                throw new ArgumentException("Invalid college ID.");
            }

            if (request.DepartmentId.HasValue &&
                request.DepartmentId <= 0)
            {
                throw new ArgumentException("Invalid department ID.");
            }

            request.Search =
                string.IsNullOrWhiteSpace(request.Search)
                    ? null
                    : request.Search.Trim();

            var response = await _facultyRepository.GetFacultyListAsync(request);
            var items = response.Data.ToList();
            if (items.Count > 0)
            {
                var userIds = items.Select(x => x.UserId).Where(id => id > 0).Distinct().ToArray();
                if (userIds.Length > 0)
                {
                    var states = await LoadInvitationStatesAsync(userIds);
                    foreach (var item in items)
                    {
                        if (!states.TryGetValue(item.UserId, out var state)) continue;
                        item.MustChangePassword = state.MustChangePassword;
                        item.AccountStatus = state.Computed.AccountStatus;
                        item.InvitationStatus = state.Computed.InvitationStatus;
                        item.EmailStatus = state.Computed.EmailStatus;
                        item.LastEmailAttempt = state.Computed.LastEmailAttempt;
                        item.ExpiresAt = state.Computed.ExpiresAt;
                        item.AttemptCount = state.Computed.AttemptCount;
                        item.RetryAfterSeconds = state.Computed.RetryAfterSeconds;
                        item.CanResendRegistrationEmail = state.Computed.CanResendRegistrationEmail;
                    }
                }
                response.Data = items;
            }
            return response;
        }

        private async Task<Dictionary<long, (bool MustChangePassword, ComputedInvitationState Computed)>> LoadInvitationStatesAsync(long[] userIds)
        {
            var connection = _context.Database.GetDbConnection();
            var shouldClose = connection.State != ConnectionState.Open;
            if (shouldClose)
                await connection.OpenAsync();
            try
            {
                var rows = await connection.QueryAsync<InvitationMetadataRow>("""
                    SELECT u.user_id AS UserId,
                           u.email AS Email,
                           u.status AS UserStatus,
                           u.deleted_at AS DeletedAt,
                           u.must_change_password AS MustChangePassword,
                           COALESCE(c.status=1 AND c.deleted_at IS NULL,0) AS CollegeActive,
                           (EXISTS(SELECT 1 FROM college_user_mappings m JOIN college_settings cs ON cs.college_setting_id=m.college_setting_id
                                   WHERE m.user_id=u.user_id AND m.status=1 AND m.removed_at IS NULL AND cs.status=1 AND cs.college_id=u.college_id)
                            OR EXISTS(SELECT 1 FROM faculty f JOIN college_settings cs ON cs.college_id=f.college_id
                                      WHERE f.user_id=u.user_id AND f.college_id=u.college_id AND f.deleted_at IS NULL AND cs.status=1)) AS Mapped,
                           i.purpose AS Purpose,
                           i.delivery_status AS DeliveryStatus,
                           i.created_at AS IssuedAt,
                           i.last_attempt_at AS LastEmailAttempt,
                           i.expires_at AS ExpiresAt,
                           i.consumed_at AS ConsumedAt,
                           i.smtp_accepted_at AS SmtpAcceptedAt,
                           COALESCE(i.attempt_count,0) AS AttemptCount,
                           EXISTS(SELECT 1 FROM user_access_audits a WHERE a.target_user_id=u.user_id AND a.action='password_setup_completed') AS SetupCompletedEvidence
                    FROM users u
                    LEFT JOIN colleges c ON c.college_id=u.college_id
                    LEFT JOIN user_access_invitations i ON i.user_id=u.user_id
                    WHERE u.user_id IN @userIds;
                    """, new { userIds });

                var result = new Dictionary<long, (bool, ComputedInvitationState)>();
                foreach (var row in rows)
                {
                    result[row.UserId] = (row.MustChangePassword, UserInvitationStatusHelper.Compute(row));
                }
                return result;
            }
            finally
            {
                if (shouldClose && connection.State == ConnectionState.Open)
                    await connection.CloseAsync();
            }
        }

        public async Task<FacultyWorkloadResponseDto?>
            GetFacultyWorkloadAsync(long facultyId)
        {
            if (facultyId <= 0)
                throw new ArgumentException("Invalid faculty ID.");

            var workload = await _facultyRepository.GetFacultyWorkloadAsync(facultyId);
            if (workload is not null)
                return workload;

            // A faculty member without allocations may have no aggregate row.
            var faculty = await _facultyRepository.GetFacultyDetailsAsync(facultyId);
            return faculty is null ? null : new FacultyWorkloadResponseDto
            {
                FacultyId = faculty.FacultyId,
                FacultyCode = faculty.FacultyCode,
                FacultyName = faculty.FacultyName
            };
        }
    }
}
