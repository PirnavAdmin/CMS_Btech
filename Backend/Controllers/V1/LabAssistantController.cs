
using System.ComponentModel.DataAnnotations;
using BTech.DTOs.LabAssistant;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/lab-assistant")]
public sealed class LabAssistantController(ILabAssistantService service) : ControllerBase
{
    private async Task<IActionResult> Run<T>(Func<long, long, Task<T>> action)
    {
        try
        {
            var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
            var userId = CollegeDataScope.Actor(HttpContext);

            Response.Headers.CacheControl = "no-store";

            var data = await action(collegeId, userId);

            return data is LabPhoto photo
                ? File(photo.Bytes, photo.ContentType)
                : Ok(new { success = true, data });
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new
            {
                success = false,
                code = ex.Code,
                message = ex.Message
            });
        }
    }

    // Equipment CRUD

    [HttpPost("equipment")]
    public Task<IActionResult> CreateEquipment(EquipmentInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.CreateEquipmentAsync(college, user, input, ct));

    [HttpPut("equipment/{id:long}")]
    public Task<IActionResult> UpdateEquipment(long id, EquipmentInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.UpdateEquipmentAsync(college, user, id, input, ct));

    [HttpDelete("equipment/{id:long}")]
    public Task<IActionResult> DeleteEquipment(long id, CancellationToken ct) =>
        Run((college, user) =>
            service.DeleteEquipmentAsync(college, user, id, ct));

    // Workspace

    [HttpGet("workspace")]
    public Task<IActionResult> Workspace(
        [FromQuery] DateTime? date,
        [FromQuery, Range(1, 7)] int days = 1,
        CancellationToken ct = default) =>
        Run((college, user) =>
            service.WorkspaceAsync(
                college,
                user,
                date ?? DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromMinutes(330)).Date,
                days,
                ct));

    // Stock

    [HttpPost("stock/{id:long}/usage")]
    public Task<IActionResult> StockUse(long id, QuantityInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.StockUseAsync(college, user, id, input, ct));

    [HttpPost("stock/{id:long}/requests")]
    public Task<IActionResult> StockRequest(long id, StockRequestInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.StockRequestAsync(college, user, id, input, ct));

    // Maintenance

    [HttpPost("maintenance")]
    [RequestSizeLimit(LabAssistantUploadLimits.MultipartRequestBytes)]
    public Task<IActionResult> Maintenance([FromForm] MaintenanceInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.MaintenanceAsync(college, user, input, ct));

    [HttpGet("maintenance/{id:long}/photo")]
    public Task<IActionResult> MaintenancePhoto(long id, CancellationToken ct) =>
        Run((college, user) =>
            service.MaintenancePhotoAsync(college, user, id, ct));

    // Practicals

    [HttpPut("practicals/{id:long}/checklist")]
    public Task<IActionResult> Practical(long id, PracticalInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.PracticalAsync(college, user, id, input, ct));

    // Safety inspections

    [HttpPost("safety/inspections")]
    [RequestSizeLimit(LabAssistantUploadLimits.MultipartRequestBytes)]
    public Task<IActionResult> Inspection([FromForm] InspectionInput input, CancellationToken ct) =>
        Run((college, user) =>
            service.InspectionAsync(college, user, input, ct));

    [HttpGet("safety/inspections/{id:long}")]
    public Task<IActionResult> InspectionDetails(long id, CancellationToken ct) =>
        Run((college, user) =>
            service.InspectionDetailsAsync(college, user, id, ct));

    [HttpGet("safety/inspections/{id:long}/photo")]
    public Task<IActionResult> InspectionPhoto(long id, CancellationToken ct) =>
        Run((college, user) =>
            service.InspectionPhotoAsync(college, user, id, ct));
}
