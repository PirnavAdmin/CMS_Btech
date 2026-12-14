using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize(Roles = "SUPER_ADMIN")]
[Route("api/v1/tenants")]
public sealed class SuperAdminTenantsController : ControllerBase
{
    private readonly BTech.MultiTenancy.ITenantCatalogService _catalog;
    private readonly BTech.MultiTenancy.ITenantProvisioningService _provisioning;
    private readonly BTech.MultiTenancy.TenantSchemaDeploymentService _schemaDeployment;
    private readonly BTech.MultiTenancy.TenantMasterInitializer _initializer;

    public SuperAdminTenantsController(
        BTech.MultiTenancy.ITenantCatalogService catalog,
        BTech.MultiTenancy.ITenantProvisioningService provisioning,
        BTech.MultiTenancy.TenantSchemaDeploymentService schemaDeployment,
        BTech.MultiTenancy.TenantMasterInitializer initializer)
    {
        _catalog = catalog;
        _provisioning = provisioning;
        _schemaDeployment = schemaDeployment;
        _initializer = initializer;
    }

    [HttpGet]
    public async Task<IActionResult> ListTenants(CancellationToken cancellationToken)
    {
        var tenants = await _catalog.GetAllTenantsAsync(cancellationToken);
        return Ok(new { success = true, data = tenants });
    }

    [HttpGet("inspect")]
    public async Task<IActionResult> Inspect(CancellationToken cancellationToken)
    {
        var summary = await _initializer.InspectTenancyAsync(cancellationToken);
        return Ok(new { success = true, data = new { summary } });
    }

    [HttpPost("{collegeId:long}/provision")]
    public async Task<IActionResult> Provision(
        long collegeId,
        [FromBody] ProvisionTenantRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await _provisioning.ProvisionTenantAsync(
            collegeId,
            request?.CollegeName ?? $"College {collegeId}",
            request?.CollegeCode,
            request?.OrganizationId,
            User.Identity?.Name ?? "super-admin",
            cancellationToken);

        return result.Success
            ? Ok(new { success = true, data = result })
            : StatusCode(500, new { success = false, message = result.ErrorMessage, data = result });
    }

    [HttpPost("{collegeId:long}/suspend")]
    public async Task<IActionResult> Suspend(long collegeId, CancellationToken cancellationToken)
    {
        await _catalog.UpdateTenantStatusAsync(collegeId, "SUSPENDED", cancellationToken);
        return Ok(new { success = true, message = $"College {collegeId} tenant suspended." });
    }

    [HttpPost("{collegeId:long}/activate")]
    public async Task<IActionResult> Activate(long collegeId, CancellationToken cancellationToken)
    {
        await _catalog.UpdateTenantStatusAsync(collegeId, "ACTIVE", cancellationToken);
        return Ok(new { success = true, message = $"College {collegeId} tenant activated." });
    }

    [HttpPost("sync-schemas")]
    public async Task<IActionResult> SyncSchemas([FromBody] SyncSchemasRequest? request, CancellationToken cancellationToken)
    {
        var outcomes = await _schemaDeployment.SyncAllActiveTenantsAsync(request?.ScriptPathOrFolder, cancellationToken);
        return Ok(new { success = outcomes.All(o => o.Success), data = outcomes });
    }

    public sealed record ProvisionTenantRequest(string? CollegeName, string? CollegeCode, long? OrganizationId);
    public sealed record SyncSchemasRequest(string? ScriptPathOrFolder);
}
