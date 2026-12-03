
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1
{
    [ApiController]
    [Route("api/v1/staff/dashboard")]
    [Authorize]
    public class StaffDashboardController : ControllerBase
    {
        private readonly IStaffDashboardService _service;

        public StaffDashboardController(
            IStaffDashboardService service)
        {
            _service = service;
        }

        [HttpGet]
        public async Task<IActionResult> GetDashboard(
            [FromQuery] DateOnly? date)
        {
            try
            {
                var collegeId =
                    CollegeDataScope.Resolve(
                        HttpContext, required: true)!.Value;

                var userId =
                    CollegeDataScope.Actor(HttpContext);

                var dashboardDate = date ?? DateOnly.FromDateTime(
                    DateTime.Today);

                var result =
                    await _service.GetDashboardAsync(
                        collegeId, userId, dashboardDate);

                return Ok(new
                {
                    success = true,
                    message = "Staff dashboard retrieved successfully.",
                    data = result
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new
                {
                    success = false,
                    message = ex.Message
                });
            }
            catch (InvalidOperationException ex)
            {
                return NotFound(new
                {
                    success = false,
                    message = ex.Message
                });
            }
        }
    }
}
