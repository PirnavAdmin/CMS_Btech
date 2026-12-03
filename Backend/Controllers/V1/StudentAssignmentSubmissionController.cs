using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/student-portal/assignments/{id:long:min(1)}/submission")]
public sealed class StudentAssignmentSubmissionController(IConfiguration configuration) : ControllerBase
{
    private const int MaxFileBytes = 5 * 1024 * 1024;
    private const int MaxRequestBytes = MaxFileBytes + 64 * 1024;

    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxFileBytes)]
    public async Task<IActionResult> Submit(long id, IFormFile? file, CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return Error(403, "STUDENT_REQUIRED", "An active student account is required.");

        if (file is null || file.Length is <= 0 or > MaxFileBytes)
            return Error(400, "INVALID_FILE", "Choose one file up to 5 MB.");

        var fileName = Path.GetFileName(file.FileName.Replace('\\', '/')).Trim();
        if (string.IsNullOrWhiteSpace(fileName) || fileName.Length > 255 || fileName.Any(char.IsControl))
            return Error(400, "INVALID_FILE", "Choose a file with a valid name.");

        try
        {
            var userId = CollegeDataScope.Actor(HttpContext);
            var collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;

            await using var buffer = new MemoryStream((int)file.Length);
            await file.CopyToAsync(buffer, cancellationToken);
            await using var connection = new MySqlConnection(configuration.GetConnectionString("DefaultConnection"));
            await connection.OpenAsync(cancellationToken);
            var saved = await connection.QuerySingleAsync<SubmissionResult>(new CommandDefinition(
                "sp_tf_student_assignment_submit",
                new { p_user = userId, p_college = collegeId, p_id = id, p_name = fileName, p_bytes = buffer.ToArray() },
                commandType: System.Data.CommandType.StoredProcedure, cancellationToken: cancellationToken));

            return StatusCode(201, new
            {
                success = true,
                data = new { assignmentId = id, fileId = saved.FileId, submittedAt = saved.SubmittedAt, submissionStatus = "Submitted" }
            });
        }
        catch (ContractException ex)
        {
            return Error(ex.StatusCode, ex.Code, ex.Message);
        }
        catch (MySqlException ex) when (ex.Number == 1644)
        {
            return ex.Message switch
            {
                "TF_NOT_FOUND" => Error(404, ex.Message, "This assignment is unavailable for your account."),
                "TF_SUBMISSION_WINDOW" => Error(409, ex.Message, "The assignment is outside its submission dates."),
                "TF_RESUBMISSION_DISABLED" => Error(409, ex.Message, "Your work is already submitted and resubmission is disabled."),
                "TF_SUBMISSION_GRADED" => Error(409, ex.Message, "Your work has been evaluated and can no longer be resubmitted."),
                _ => throw new InvalidOperationException("The assignment submission procedure returned an unexpected error.", ex)
            };
        }
    }

    private ObjectResult Error(int status, string code, string message) =>
        StatusCode(status, new { success = false, code, message });

    private sealed class SubmissionResult
    {
        public long FileId { get; set; }
        public string SubmittedAt { get; set; } = "";
    }
}
