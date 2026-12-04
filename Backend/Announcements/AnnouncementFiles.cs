using System.Security.Cryptography;
using System.Text.RegularExpressions;
using BTech.DocumentManagement;

namespace BTech.Announcements;

public static class AnnouncementFiles
{
    public const long MaxPdfBytes = DocumentFileValidator.MaxFileBytes;
    public const long MaxRequestBytes = DocumentFileValidator.MaxRequestBytes;

    public sealed record ValidatedPdf(string OriginalName, string MimeType, byte[] Bytes, string Sha256Hex);

    public static string Root(IWebHostEnvironment env) =>
        Path.Combine(env.ContentRootPath, "App_Data", "AnnouncementAttachments");

    public static async Task<ValidatedPdf> ValidatePdfAsync(IFormFile? file, CancellationToken ct)
    {
        if (file is null)
            throw new AnnouncementApiException(400, "INVALID_ATTACHMENT", "Please select a PDF file.");

        DocumentFileValidator.ValidatedFile validated;
        try
        {
            validated = await DocumentFileValidator.ValidateAsync(file, ct);
        }
        catch (DocumentApiException ex)
        {
            throw new AnnouncementApiException(ex.StatusCode, "INVALID_ATTACHMENT", ex.Message);
        }

        if (!string.Equals(validated.Extension, ".pdf", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(validated.MimeType, "application/pdf", StringComparison.OrdinalIgnoreCase))
        {
            throw new AnnouncementApiException(400, "INVALID_ATTACHMENT",
                "Only valid PDF files (.pdf) up to 10 MB are allowed for Examination Schedules.");
        }

        var sha256 = Convert.ToHexString(SHA256.HashData(validated.Bytes)).ToLowerInvariant();
        return new ValidatedPdf(validated.OriginalName, validated.MimeType, validated.Bytes, sha256);
    }

    public static async Task<string> SaveAsync(IWebHostEnvironment env, byte[] bytes, CancellationToken ct)
    {
        var root = Root(env);
        Directory.CreateDirectory(root);
        var storedName = Guid.NewGuid().ToString("N") + ".pdf";
        var path = Path.Combine(root, storedName);
        await File.WriteAllBytesAsync(path, bytes, ct);
        return storedName;
    }

    public static string Resolve(IWebHostEnvironment env, string stored)
    {
        if (string.IsNullOrWhiteSpace(stored) ||
            !Regex.IsMatch(stored, @"\A[a-f0-9]{32}\.pdf\z", RegexOptions.CultureInvariant))
        {
            throw new AnnouncementApiException(404, "ATTACHMENT_NOT_FOUND",
                "Announcement attachment is unavailable through the protected file store.");
        }

        var path = Path.Combine(Root(env), stored);
        if (!File.Exists(path))
        {
            throw new AnnouncementApiException(404, "ATTACHMENT_NOT_FOUND",
                "Announcement attachment file does not exist on this server.");
        }

        return path;
    }

    public static void TryDelete(IWebHostEnvironment env, string? stored)
    {
        if (string.IsNullOrWhiteSpace(stored) ||
            !Regex.IsMatch(stored, @"\A[a-f0-9]{32}\.pdf\z", RegexOptions.CultureInvariant))
        {
            return;
        }

        try
        {
            var path = Path.Combine(Root(env), stored);
            if (File.Exists(path))
                File.Delete(path);
        }
        catch
        {
            // Best-effort cleanup; ignore I/O errors during rollback/cleanup.
        }
    }
}
