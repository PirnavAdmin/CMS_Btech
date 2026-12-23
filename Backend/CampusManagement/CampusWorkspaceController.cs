using System.Data;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.CampusManagement;

[ApiController, Authorize, Route("api/v1/campus-workspace")]
public sealed class CampusWorkspaceController(IConfiguration config, BTech.MultiTenancy.ITenantConnectionFactory tenantConnections) : ControllerBase
{
    [HttpGet("status")]
    public async Task<IActionResult> GetStatus([FromQuery] long? collegeId, CancellationToken cancellationToken)
    {
        var selectedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var connection = await tenantConnections.OpenConnectionForCollegeAsync(selectedCollegeId, cancellationToken);
        var tableExists = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'campus_existing_data_assignments'",
            cancellationToken: cancellationToken)) > 0;
        var hasCampuses = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM campuses WHERE college_id=@college AND status=1 AND deleted_at IS NULL",
            new { college = selectedCollegeId }, cancellationToken: cancellationToken)) > 0;
        var assigned = tableExists && await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            "SELECT COUNT(*) FROM campus_existing_data_assignments WHERE college_id=@college",
            new { college = selectedCollegeId }, cancellationToken: cancellationToken)) > 0;
        return Ok(new { success = true, data = new { hasCampuses, isAssigned = assigned, campusModeActive = hasCampuses && assigned } });
    }

    [HttpGet("campuses")]
    public async Task<IActionResult> GetCampuses([FromQuery] long? collegeId, CancellationToken cancellationToken)
    {
        if (!config.GetValue<bool>("CampusWorkspace:Enabled"))
            throw new ContractException(409, "CAMPUS_WORKSPACE_DISABLED", "Campus workspace is disabled on this backend.");
        var selectedCollegeId = CollegeDataScope.Resolve(HttpContext, collegeId, required: true)!.Value;
        await using var connection = await tenantConnections.OpenConnectionForCollegeAsync(selectedCollegeId, cancellationToken);
        var campuses = await connection.QueryAsync<CampusOption>(new CommandDefinition(
            "sp_campus_workspace_options", new
            {
                p_user_id = CollegeDataScope.Actor(HttpContext), p_college_id = selectedCollegeId,
                p_super_admin = CollegeDataScope.IsSuper(HttpContext)
            }, commandType: CommandType.StoredProcedure, cancellationToken: cancellationToken));
        Response.Headers["Cache-Control"] = "no-store";
        return Ok(new { success = true, data = campuses });
    }

    public sealed class CampusOption
    {
        public long CollegeId { get; set; }
        public long CampusId { get; set; }
        public string Code { get; set; } = "";
        public string Name { get; set; } = "";
        public bool IsMainCampus { get; set; }
    }
}
