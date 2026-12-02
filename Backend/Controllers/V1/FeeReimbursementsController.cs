using BTech.DTOs.Fees;
using BTech.Services.Fees;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/fee-reimbursements")]
public sealed class FeeReimbursementsController(FeeReimbursementService service) : ControllerBase
{
    [HttpGet("template")]
    public async Task<IActionResult> DownloadTemplate(
        [FromQuery] long? collegeId = null,
        [FromQuery] string format = "xlsx")
    {
        var (bytes, contentType, fileName) = await service.GenerateTemplateAsync(collegeId, format);
        return File(bytes, contentType, fileName);
    }

    [HttpPost("preview")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Preview(
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null,
        IFormFile? file = null,
        CancellationToken ct = default) =>
        Ok(new { success = true, data = await service.PreviewAsync(collegeId, academicYearId, file, ct) });

    [HttpPost("commit")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Commit(
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null,
        IFormFile? file = null,
        CancellationToken ct = default) =>
        Ok(new { success = true, data = await service.CommitAsync(collegeId, academicYearId, file, ct) });

    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] FeeReimbursementFilterQuery query) =>
        Ok(new { success = true, data = await service.SearchAsync(query) });

    [HttpPatch("{reimbursementId:long}/status")]
    public async Task<IActionResult> UpdateStatus(long reimbursementId, [FromBody] UpdateReimbursementStatusRequest request) =>
        Ok(new { success = true, data = await service.UpdateStatusAsync(reimbursementId, request) });

    [HttpPost("{reimbursementId:long}/government-receipt")]
    public async Task<IActionResult> RecordGovernmentReceipt(long reimbursementId, [FromBody] RecordGovernmentReceiptRequest request) =>
        Ok(new { success = true, data = await service.RecordGovernmentReceiptAsync(reimbursementId, request) });

    [HttpGet("lookup")]
    public async Task<IActionResult> LookupForAdmission(
        [FromQuery] string hallTicketNo,
        [FromQuery] string? entranceExam = null,
        [FromQuery] long? academicYearId = null,
        [FromQuery] long? feeStructureId = null,
        [FromQuery] long? collegeId = null) =>
        Ok(new { success = true, data = await service.LookupForAdmissionAsync(collegeId, hallTicketNo, entranceExam, academicYearId, feeStructureId) });

    [HttpGet("student-summary")]
    public async Task<IActionResult> StudentSummary(
        [FromQuery] long? collegeId = null,
        [FromQuery] long? academicYearId = null) =>
        Ok(new { success = true, data = await service.GetStudentSummariesAsync(collegeId, academicYearId) });
}
