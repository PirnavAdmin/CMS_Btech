using BTech.Services;
using BTech.DTOs.StudentProfile;
using BTech.Services.Interfaces;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using System.Security.Claims;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/profile/photo")]
public sealed class ProfilePhotoController(
    IConfiguration configuration,
    IWebHostEnvironment environment,
    IProfileService profileService,
    IStudentPersonalInformationService studentPersonalInformationService) : ControllerBase
{
    [HttpPost, RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> Upload(IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0 || file.Length > 5 * 1024 * 1024)
            return BadRequest(new { success = false, message = "Choose a photo of 5 MB or smaller." });
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        await using var input=file.OpenReadStream();
        var header = new byte[12];
        var read = await input.ReadAsync(header, ct);
        var valid = read >= 12 && extension switch
        {
            ".png" => header.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            ".jpg" or ".jpeg" => header[0] == 255 && header[1] == 216 && header[2] == 255,
            ".webp" => System.Text.Encoding.ASCII.GetString(header, 0, 4) == "RIFF" && System.Text.Encoding.ASCII.GetString(header, 8, 4) == "WEBP",
            _ => false
        };
        if (!valid) return BadRequest(new { success = false, message = "Upload a valid PNG, JPEG or WebP image." });

        var actor = CollegeDataScope.Actor(HttpContext);
        var currentProfile = await profileService.GetProfileAsync(actor);
        if (currentProfile?.Roles.Any(role => string.Equals(role, "STUDENT", StringComparison.OrdinalIgnoreCase)) == true)
        {
            if (currentProfile.StudentId is not > 0)
                return NotFound(new { success = false, message = "Your student profile could not be found." });

            return await SaveStudentPhotoAsync(currentProfile.StudentId.Value, actor, file, extension, header, read, input, ct);
        }

        var collegeId = CollegeDataScope.Resolve(HttpContext, required: false);
        var collegeSegment = collegeId.HasValue ? $"college_{collegeId.Value}" : "platform";
        var directory = Path.Combine(environment.ContentRootPath, "wwwroot", "uploads", "profile-photos", collegeSegment);
        Directory.CreateDirectory(directory);
        var name = $"{Guid.NewGuid():N}{extension}";
        var path = Path.Combine(directory, name);
        var imagePath = $"/uploads/profile-photos/{collegeSegment}/{name}";
        await using var c = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
        await c.OpenAsync(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        try
        {
            await using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write))
            { await output.WriteAsync(header.AsMemory(0, read), ct); await input.CopyToAsync(output, ct); }
            await c.ExecuteAsync(new CommandDefinition("""
                INSERT INTO employee_profiles(user_id,profile_image_path,status,created_by,updated_by)
                VALUES(@actor,@imagePath,1,@actor,@actor)
                ON DUPLICATE KEY UPDATE profile_image_path=@imagePath,updated_by=@actor,updated_at=UTC_TIMESTAMP()
                """, new { actor, imagePath }, tx, cancellationToken: ct));
            await c.ExecuteAsync(new CommandDefinition("""
                INSERT INTO backend_contract_audit(college_id,resource,record_id,action,actor_id,correlation_id)
                SELECT college_id,'profile-photo',user_id,'PHOTO_UPDATED',@actor,@trace FROM users WHERE user_id=@actor
                """, new { actor, trace = HttpContext.TraceIdentifier }, tx, cancellationToken: ct));
            await tx.CommitAsync(ct);
            return Ok(new { success = true, data = new { profileImagePath = imagePath } });
        }
        catch { DeleteFileIfPresent(path); throw; }
    }

    [HttpDelete]
    public async Task<IActionResult> Remove(CancellationToken ct)
    {
        var actor = CollegeDataScope.Actor(HttpContext);
        var profile = await profileService.GetProfileAsync(actor);
        if (profile?.Roles.Any(role => string.Equals(role, "STUDENT", StringComparison.OrdinalIgnoreCase)) != true)
            return Forbid();
        if (profile.StudentId is not > 0)
            return NotFound(new { success = false, message = "Your student profile could not be found." });

        try
        {
            var updated = await studentPersonalInformationService.UpdateAsync(
                profile.StudentId.Value,
                new UpdateStudentPersonalInformationRequestDto
                {
                    ProfilePhoto = string.Empty,
                    ChangeReason = "Removed profile photo from My Academics."
                },
                actor,
                HttpContext.Connection.RemoteIpAddress?.ToString(),
                Request.Headers.UserAgent.ToString());

            if (updated == null)
                return NotFound(new { success = false, message = "Your student profile could not be found." });

            TryDeleteStoredStudentPhoto(profile.ProfileImagePath);
            return Ok(new { success = true, data = new { profileImagePath = (string?)null } });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { success = false, message = ex.Message });
        }
    }

    private async Task<IActionResult> SaveStudentPhotoAsync(
        long studentId, long actor, IFormFile file, string extension,
        byte[] header, int read, Stream input, CancellationToken ct)
    {
        var webRoot = environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot");
        var directory = Path.Combine(webRoot, "uploads", "profile-photos");
        Directory.CreateDirectory(directory);
        var name = $"student_{studentId}_{Guid.NewGuid():N}{extension}";
        var path = Path.Combine(directory, name);
        var imagePath = "/uploads/profile-photos/" + name;
        var profile = await profileService.GetProfileAsync(actor);

        try
        {
            await using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write))
            {
                await output.WriteAsync(header.AsMemory(0, read), ct);
                await input.CopyToAsync(output, ct);
            }

            var updated = await studentPersonalInformationService.UpdateAsync(
                studentId,
                new UpdateStudentPersonalInformationRequestDto
                {
                    ProfilePhoto = imagePath,
                    ChangeReason = "Uploaded profile photo from My Academics."
                },
                actor,
                HttpContext.Connection.RemoteIpAddress?.ToString(),
                Request.Headers.UserAgent.ToString());

            if (updated == null)
            {
                DeleteFileIfPresent(path);
                return NotFound(new { success = false, message = "Your student profile could not be found." });
            }

            TryDeleteStoredStudentPhoto(profile?.ProfileImagePath);
            return Ok(new { success = true, message = "Profile photo uploaded successfully.", data = new { profileImagePath = imagePath } });
        }
        catch (ArgumentException ex)
        {
            DeleteFileIfPresent(path);
            return BadRequest(new { success = false, message = ex.Message });
        }
        catch
        {
            DeleteFileIfPresent(path);
            throw;
        }
    }

    private void TryDeleteStoredStudentPhoto(string? imagePath)
    {
        const string prefix = "/uploads/profile-photos/";
        if (string.IsNullOrWhiteSpace(imagePath) || !imagePath.StartsWith(prefix, StringComparison.Ordinal)) return;
        var fileName = Path.GetFileName(imagePath);
        if (string.IsNullOrWhiteSpace(fileName)) return;
        var webRoot = environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot");
        DeleteFileIfPresent(Path.Combine(webRoot, "uploads", "profile-photos", fileName));
    }

    private static void DeleteFileIfPresent(string path)
    {
        if (System.IO.File.Exists(path)) System.IO.File.Delete(path);
    }
}
