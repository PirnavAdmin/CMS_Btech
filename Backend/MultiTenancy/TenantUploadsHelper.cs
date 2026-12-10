namespace BTech.MultiTenancy;

public static class TenantUploadsHelper
{
    public static string GetCollegeUploadDirectory(string contentRootPath, long collegeId, params string[] subFolders)
    {
        var segments = new List<string>(subFolders.Length + 3)
        {
            contentRootPath,
            "Uploads",
            $"college_{collegeId}"
        };
        segments.AddRange(subFolders);
        var path = Path.Combine(segments.ToArray());
        Directory.CreateDirectory(path);
        return path;
    }

    public static bool IsPathOwnedByCollege(string contentRootPath, long collegeId, string candidatePath)
    {
        if (string.IsNullOrWhiteSpace(candidatePath))
        {
            return false;
        }

        var fullCandidate = Path.GetFullPath(candidatePath);
        var tenantRoot = Path.GetFullPath(Path.Combine(contentRootPath, "Uploads", $"college_{collegeId}"));
        var legacyRoot = Path.GetFullPath(Path.Combine(contentRootPath, "Uploads"));

        return fullCandidate.StartsWith(tenantRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
            || fullCandidate.StartsWith(legacyRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
    }
}
