using System.Security.Claims;
using BTech.DTOs.StudentAdmission;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1
{
    [ApiController]
    [Route("api/v1/student-admissions")]
    [Authorize]
    public class StudentAdmissionsController : ControllerBase
    {
        private readonly IStudentAdmissionService _service;
        private readonly BTech.Services.Fees.AdmissionFeePlanCoordinator _fees;
        private readonly ILogger<StudentAdmissionsController> _logger;

        public StudentAdmissionsController(
            IStudentAdmissionService service,
            ILogger<StudentAdmissionsController> logger, BTech.Services.Fees.AdmissionFeePlanCoordinator fees)
        {
            _service = service;
            _fees = fees;
            _logger = logger;
        }

        [HttpGet("{admissionId:long}/fee-plan")]
        public async Task<IActionResult> GetAssignedFeePlan(long admissionId) =>
            Ok(new { success = true, data = await _fees.GetAuthorizedAsync(admissionId) });

        [HttpPost("check-email")]
        public async Task<IActionResult> CheckEmail([FromBody] string email, [FromQuery] long? admissionId)
        {
            if (string.IsNullOrWhiteSpace(email) || email.Length > 500)
                return BadRequest(new { message = "Enter a valid student email." });
            return Ok(new { available = !await _service.IsEmailInUseAsync(email, admissionId) });
        }

        // GET /api/v1/student-admissions
        [HttpGet]
        public async Task<IActionResult> GetAll(
            [FromQuery] string? search = null,
            [FromQuery] string? admissionStatus = null,
            [FromQuery] int pageNumber = 1,
            [FromQuery] int pageSize = 100,
            [FromQuery] long? courseId = null, [FromQuery] long? departmentId = null,
            [FromQuery] long? branchId = null, [FromQuery] long? semesterId = null,
            [FromQuery] long? academicYearId = null,
            [FromQuery] long? collegeId = null)
        {
            if (pageNumber<1 || pageSize<1 || pageSize>100) return BadRequest(new {success=false,message="PageNumber must be positive; PageSize must be between 1 and 100."});
            var effectivePageSize = Request.Query.ContainsKey("pageNumber") || Request.Query.ContainsKey("pageSize") ? pageSize : 0;

            long? resolvedCollegeId = collegeId;
            if (!resolvedCollegeId.HasValue || resolvedCollegeId <= 0)
            {
                try
                {
                    resolvedCollegeId = BTech.Services.CollegeDataScope.Resolve(HttpContext, collegeId);
                }
                catch
                {
                    var val = User.FindFirst("collegeId")?.Value ?? User.FindFirst("college_id")?.Value ?? User.FindFirst(ClaimTypes.GroupSid)?.Value;
                    if (long.TryParse(val, out var cId) && cId > 0 && !User.IsInRole("SUPER_ADMIN"))
                    {
                        resolvedCollegeId = cId;
                    }
                }
            }

            var result = await _service.GetAllAsync(
                search,
                admissionStatus,
                pageNumber,
                effectivePageSize, courseId, departmentId, branchId, semesterId, academicYearId, resolvedCollegeId);

            return Ok(new
            {
                success = true,
                message = "Student admission records retrieved successfully.",
                data = result
            });
        }

        // POST /api/v1/student-admissions
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateStudentAdmissionDto dto)
        {
            try
            {
                var result = await _service.CreateAsync(dto, GetUserId());
                return StatusCode(201, new
                {
                    success = true,
                    message = "Student admission/registration record created successfully.",
                    data = result
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { success = false, message = ex.Message, data = (object?)null });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Student admission create failed.");
                throw;
            }
        }

        // PUT /api/v1/student-admissions/{admissionId}
        [HttpPut("{admissionId:long}")]
        public async Task<IActionResult> Update(
            long admissionId,
            [FromBody] UpdateStudentAdmissionDto dto)
        {
            try
            {
                var result = await _service.UpdateAsync(admissionId, dto, GetUserId());
                if (result == null)
                    return NotFound(new { success = false, message = "Student admission record not found.", data = (object?)null });

                return Ok(new
                {
                    success = true,
                    message = "Student admission/registration record updated successfully.",
                    data = result
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { success = false, message = ex.Message, data = (object?)null });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Student admission update failed. AdmissionId={AdmissionId}", admissionId);
                throw;
            }
        }

        // GET is included to verify create/update results in Swagger.
        [HttpGet("{admissionId:long}")]
        public async Task<IActionResult> GetById(long admissionId)
        {
            try
            {
                var result = await _service.GetByIdAsync(admissionId);
                if (result == null)
                    return NotFound(new { success = false, message = "Student admission record not found.", data = (object?)null });

                return Ok(new { success = true, message = "Student admission record retrieved successfully.", data = result });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { success = false, message = ex.Message, data = (object?)null });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Student admission lookup failed. AdmissionId={AdmissionId}", admissionId);
                throw;
            }
        }

        private long GetUserId()
        {
            var claim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (claim == null || !long.TryParse(claim.Value, out var userId) || userId <= 0)
                throw new UnauthorizedAccessException("Invalid authenticated user.");
            return userId;
        }
    }
}
