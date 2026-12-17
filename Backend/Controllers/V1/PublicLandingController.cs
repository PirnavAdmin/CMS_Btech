using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[AllowAnonymous]
[Route("api/v1/public")]
public sealed class PublicLandingController : ControllerBase
{
    private readonly IConfiguration _config;
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;

    public PublicLandingController(IConfiguration config, BTech.MultiTenancy.ITenantConnectionFactory tenantConnections)
    {
        _config = config;
        _tenantConnections = tenantConnections;
    }

    private sealed class CollegeSummaryRow
    {
        public string? CollegeName { get; set; }
        public string? UniversityName { get; set; }
        public string? Website { get; set; }
        public string? City { get; set; }
        public string? State { get; set; }
    }

    private sealed class ProgramRow
    {
        public string? Code { get; set; }
        public string? Name { get; set; }
        public string? ShortName { get; set; }
    }

    [HttpGet("landing")]
    public async Task<IActionResult> GetLanding(CancellationToken ct)
    {
        CollegeSummaryRow? college = null;
        var programs = new List<object>();

        try
        {
            await using var db = new MySqlConnection(_tenantConnections.GetConnectionString());
            await db.OpenAsync(ct);

            college = await db.QuerySingleOrDefaultAsync<CollegeSummaryRow>(new CommandDefinition("""
                SELECT college_name AS CollegeName,
                       university_name AS UniversityName,
                       website AS Website,
                       city AS City,
                       state AS State
                FROM colleges
                WHERE status = 1 AND deleted_at IS NULL
                ORDER BY college_id ASC
                LIMIT 1;
                """, cancellationToken: ct));

            var branchRows = await db.QueryAsync<ProgramRow>(new CommandDefinition("""
                SELECT branch_code AS Code,
                       branch_name AS Name,
                       short_name AS ShortName
                FROM branches
                WHERE status = 1 AND deleted_at IS NULL
                ORDER BY branch_id ASC
                LIMIT 12;
                """, cancellationToken: ct));

            programs = branchRows
                .Where(b => !string.IsNullOrWhiteSpace(b.Code) || !string.IsNullOrWhiteSpace(b.Name))
                .Select(b => (object)new
                {
                    code = (b.ShortName ?? b.Code ?? string.Empty).Trim(),
                    name = (b.Name ?? b.Code ?? string.Empty).Trim(),
                })
                .ToList();
        }
        catch
        {
            // Keep public landing page resilient even if database is unreachable or not yet initialized.
        }

        var collegeName = string.IsNullOrWhiteSpace(college?.CollegeName)
            ? _config["Branding:CollegeName"] ?? "Pirnav Engineering College"
            : college.CollegeName.Trim();

        var location = string.Join(", ", new[] { college?.City, college?.State }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var tagline = !string.IsNullOrWhiteSpace(college?.UniversityName)
            ? $"Affiliated to {college.UniversityName.Trim()}"
            : !string.IsNullOrWhiteSpace(location)
                ? $"Digital Campus · {location}"
                : "Digital Campus";

        return Ok(new
        {
            success = true,
            data = new
            {
                collegeName,
                tagline,
                website = college?.Website,
                programs,
                product = new
                {
                    name = _config["Branding:ProductName"] ?? "College Management System",
                    version = _config["Branding:Version"] ?? "v1.0.0",
                    developedBy = _config["Branding:DevelopedBy"] ?? "Pirnav",
                    releaseYear = _config["Branding:ReleaseYear"] ?? DateTime.UtcNow.Year.ToString(),
                    officialWebsite = _config["Branding:OfficialWebsite"] ?? "https://pirnav.com/",
                }
            }
        });
    }
}
