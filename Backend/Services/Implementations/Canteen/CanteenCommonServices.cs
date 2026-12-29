using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using BTech.MultiTenancy;
using CollegeManagement.API.Hubs;
using CollegeManagement.API.Services.Interfaces.Canteen;
using Dapper;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;

namespace CollegeManagement.API.Services.Implementations.Canteen
{
    /// <summary>Logs each Canteen audit action through BTech's configured structured file logging provider.</summary>
    public sealed class CanteenAuditService : ICanteenAuditService
    {
        private readonly ILogger<CanteenAuditService> _logger;
        private readonly ITenantContext _tenant;
        public CanteenAuditService(ILogger<CanteenAuditService> logger, ITenantContext tenant)
            => (_logger, _tenant) = (logger, tenant);

        public Task LogAsync(string action, string entityName, string? entityId = null, string? details = null,
            int? userId = null, string? userName = null, int campusId = 0, string? ipAddress = null)
            => LogActionAsync(campusId, userId, userName ?? "System", action, entityName, entityId, details);

        public Task LogActionAsync(int campusId, int? userId, string userName, string action,
            string entityName, string? entityId = null, string? details = null)
        {
            if (!_tenant.IsResolved)
                throw new TenantNotResolvedException("Canteen audit must execute inside an active college tenant.");
            _logger.LogInformation(
                "CANTEEN_AUDIT CollegeId={CollegeId} CampusId={CampusId} UserId={UserId} UserName={UserName} Action={Action} Entity={Entity} EntityId={EntityId} Details={Details}",
                _tenant.CollegeId, campusId, userId, userName, action, entityName, entityId, details);
            return Task.CompletedTask;
        }
    }

    /// <summary>
    /// Sends live Canteen events to authenticated, tenant-specific SignalR user groups.
    /// This does not claim to persist offline notifications as Inter did.
    /// </summary>
    public sealed class CanteenNotificationService : ICanteenNotificationService
    {
        private readonly ITenantContext _tenant;
        private readonly ITenantConnectionFactory _connections;
        private readonly IHubContext<NotificationHub> _hub;
        private readonly ILogger<CanteenNotificationService> _logger;

        public CanteenNotificationService(ITenantContext tenant, ITenantConnectionFactory connections,
            IHubContext<NotificationHub> hub, ILogger<CanteenNotificationService> logger)
            => (_tenant, _connections, _hub, _logger) = (tenant, connections, hub, logger);

        private long CollegeId => _tenant.CollegeId ?? throw new TenantNotResolvedException("Canteen notifications need a tenant.");

        public async Task NotifyUserAsync(int userId, string title, string message, string category = "Order", string type = "Info",
            string? actionUrl = null, string? entityId = null, string? entityType = null, int campusId = 0)
        {
            var payload = new { title, message, category, type, actionUrl, entityId, entityType, campusId };
            var eventName = string.Equals(category, "Wallet", StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(entityType, "Wallet", StringComparison.OrdinalIgnoreCase)
                ? "ReceiveCanteenWalletUpdate" : "ReceiveCanteenOrderUpdate";
            await _hub.Clients.Group(NotificationHub.UserGroup(CollegeId, userId)).SendAsync(eventName, payload);
        }

        public Task NotifyOutletAsync(int outletId, string? targetRole, string title, string message,
            string category = "Order", string type = "Info", string? actionUrl = null,
            string? entityId = null, string? entityType = null, int campusId = 0)
        {
            var roles = targetRole?.Trim().ToLowerInvariant() switch
            {
                "cashier" => new[] { "CASHIER", "CANTEEN_MANAGER", "CANTEEN_ADMIN", "COLLEGE_ADMIN" },
                "staff" => new[] { "CANTEEN_STAFF", "CANTEEN_CHEF", "CANTEEN_MANAGER", "CANTEEN_ADMIN", "COLLEGE_ADMIN" },
                _ => new[] { "CASHIER", "CANTEEN_CHEF", "CANTEEN_STAFF", "CANTEEN_MANAGER", "CANTEEN_ADMIN", "COLLEGE_ADMIN" }
            };
            return NotifyAssignedRolesAsync(roles, outletId, campusId, title, message, category, type, actionUrl, entityId, entityType);
        }

        public Task NotifyAdminsAsync(int campusId, string title, string message, string category = "System", string type = "Info",
            string? actionUrl = null, string? entityId = null, string? entityType = null)
            => NotifyAssignedRolesAsync(new[] { "CANTEEN_MANAGER", "CANTEEN_ADMIN", "COLLEGE_ADMIN" },
                0, campusId, title, message, category, type, actionUrl, entityId, entityType);

        private async Task NotifyAssignedRolesAsync(string[] roleCodes, int outletId, int campusId,
            string title, string message, string category, string type, string? actionUrl, string? entityId, string? entityType)
        {
            if (!_tenant.IsResolved) throw new TenantNotResolvedException("Canteen notification cannot run against master DB.");
            await using var connection = _connections.CreateConnection();
            var recipients = await connection.QueryAsync<long>(@"
                SELECT DISTINCT u.user_id
                FROM users u
                JOIN user_roles ur ON ur.user_id=u.user_id AND ur.status=1 AND ur.removed_at IS NULL
                JOIN roles r ON r.role_id=ur.role_id AND r.status=1 AND r.deleted_at IS NULL
                LEFT JOIN CanteenStaffAssignments ca ON ca.UserId=u.user_id AND ca.IsActive=1
                    AND (@campusId=0 OR ca.CampusId=@campusId)
                    AND (@outletId=0 OR ca.OutletId=@outletId)
                WHERE u.status=1 AND u.deleted_at IS NULL
                  AND u.college_id=@collegeId AND r.role_code IN @roleCodes
                  AND (r.role_code IN ('COLLEGE_ADMIN', 'CANTEEN_ADMIN', 'CANTEEN_MANAGER')
                       OR ca.AssignmentId IS NOT NULL)",
                new { campusId, outletId, collegeId = CollegeId, roleCodes });
            foreach (var userId in recipients)
            {
                if (userId > 0 && userId <= int.MaxValue)
                    await NotifyUserAsync((int)userId, title, message, category, type, actionUrl, entityId, entityType, campusId);
                else
                    _logger.LogWarning("Canteen recipient user ID {UserId} exceeds current legacy DTO range", userId);
            }
        }
    }

    public class CanteenMediaStorageService : ICanteenMediaStorageService
    {
        private readonly IWebHostEnvironment _environment;
        private readonly ILogger<CanteenMediaStorageService> _logger;
        private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp", ".jfif", ".avif"
        };
        private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp", "image/avif"
        };
        private const long MaxFileSizeInBytes = 10 * 1024 * 1024; // 10 MB

        private static bool HasValidImageSignature(ReadOnlySpan<byte> header, string extension)
        {
            if (extension is ".jpg" or ".jpeg" or ".jfif")
            {
                return header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF;
            }
            if (extension == ".png")
            {
                return header.Length >= 8
                    && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47
                    && header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A;
            }
            if (extension == ".webp")
            {
                return header.Length >= 12
                    && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46
                    && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50;
            }
            if (extension == ".avif")
            {
                if (header.Length < 12) return false;
                bool isFtyp = header[4] == 0x66 && header[5] == 0x74 && header[6] == 0x79 && header[7] == 0x70;
                if (!isFtyp) return false;
                var brand = System.Text.Encoding.ASCII.GetString(header.Slice(8, 4));
                return brand is "avif" or "avis" or "mif1" or "msf1";
            }
            return false;
        }

        public CanteenMediaStorageService(IWebHostEnvironment environment, ILogger<CanteenMediaStorageService> logger)
        {
            _environment = environment;
            _logger = logger;
        }

        public async Task<string> SaveImageAsync(IFormFile file, string subFolder = "menu")
        {
            if (file == null || file.Length == 0)
            {
                throw new ArgumentException("No image file provided or file is empty.");
            }

            if (file.Length > MaxFileSizeInBytes)
            {
                throw new ArgumentException($"File size exceeds maximum allowed limit of {MaxFileSizeInBytes / (1024 * 1024)}MB.");
            }

            var contentType = file.ContentType?.Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(contentType) && !AllowedContentTypes.Contains(contentType))
            {
                throw new ArgumentException($"Unsupported content type '{file.ContentType}'. Allowed types: {string.Join(", ", AllowedContentTypes)}");
            }

            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (string.IsNullOrEmpty(extension))
            {
                extension = contentType switch
                {
                    "image/jpeg" or "image/jpg" or "image/pjpeg" => ".jpg",
                    "image/png" => ".png",
                    "image/webp" => ".webp",
                    "image/avif" => ".avif",
                    _ => string.Empty
                };
            }

            if (string.IsNullOrEmpty(extension) || !AllowedExtensions.Contains(extension))
            {
                throw new ArgumentException($"Unsupported file format '{extension}'. Allowed formats: {string.Join(", ", AllowedExtensions)}");
            }

            await using var inputStream = file.OpenReadStream();
            var header = new byte[12];
            int totalRead = 0;
            while (totalRead < header.Length)
            {
                var read = await inputStream.ReadAsync(header.AsMemory(totalRead, header.Length - totalRead));
                if (read == 0) break;
                totalRead += read;
            }

            if (!HasValidImageSignature(header.AsSpan(0, totalRead), extension))
            {
                throw new ArgumentException($"File content does not match a valid {extension} image signature.");
            }

            var safeSubFolder = string.Join("_", subFolder.Split(Path.GetInvalidFileNameChars(), StringSplitOptions.RemoveEmptyEntries))
                .Replace("..", string.Empty)
                .Trim('.', '_', ' ')
                .ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(safeSubFolder))
            {
                safeSubFolder = "menu";
            }

            var webRootPath = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
            var canteenUploadsBase = Path.GetFullPath(Path.Combine(webRootPath, "uploads", "canteen"))
                .TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            var uploadsRoot = Path.GetFullPath(Path.Combine(canteenUploadsBase, safeSubFolder));
            if (!uploadsRoot.StartsWith(canteenUploadsBase, StringComparison.OrdinalIgnoreCase))
            {
                throw new ArgumentException("Invalid upload folder.");
            }
            if (!Directory.Exists(uploadsRoot))
            {
                Directory.CreateDirectory(uploadsRoot);
            }

            var uniqueFileName = $"{Guid.NewGuid():N}{extension}";
            var physicalPath = Path.Combine(uploadsRoot, uniqueFileName);

            await using (var stream = new FileStream(physicalPath, FileMode.Create))
            {
                await stream.WriteAsync(header.AsMemory(0, totalRead));
                await inputStream.CopyToAsync(stream);
            }

            _logger.LogInformation("Saved Canteen media file {FileName} to {PhysicalPath}", uniqueFileName, physicalPath);
            return $"/uploads/canteen/{safeSubFolder}/{uniqueFileName}";
        }

        public bool DeleteImage(string relativePath)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(relativePath)) return false;

                var cleanPath = relativePath.TrimStart('/').Replace('\\', '/');
                if (!cleanPath.StartsWith("uploads/", StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }

                var webRootPath = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
                var uploadsBase = Path.GetFullPath(Path.Combine(webRootPath, "uploads"))
                    .TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                var physicalPath = Path.GetFullPath(Path.Combine(webRootPath, cleanPath.Replace('/', Path.DirectorySeparatorChar)));
                if (!physicalPath.StartsWith(uploadsBase, StringComparison.OrdinalIgnoreCase))
                {
                    _logger.LogWarning("Rejected path traversal attempt in DeleteImage: {RelativePath}", relativePath);
                    return false;
                }
                if (File.Exists(physicalPath))
                {
                    File.Delete(physicalPath);
                    return true;
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting Canteen image at {RelativePath}", relativePath);
            }

            return false;
        }
    }
}
