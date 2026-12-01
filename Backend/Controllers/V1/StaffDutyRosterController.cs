using BTech.DTOs.DutyRoster;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1
{
    [ApiController]
    [Route("api/v1/staff/duty-roster")]
    [Authorize]
    public class StaffDutyRosterController : ControllerBase
    {
        private readonly IStaffDutyRosterService _service;

        public StaffDutyRosterController(
            IStaffDutyRosterService service)
        {
            _service = service;
        }

        [HttpGet]
        public async Task<IActionResult> GetDailyRoster(
            [FromQuery] DutyRosterRequestDto request)
        {
            try
            {
                var collegeId =
                    CollegeDataScope.Resolve(
                        HttpContext, required: true)!.Value;

                var userId =
                    CollegeDataScope.Actor(HttpContext);

                var result =
                    await _service.GetDailyRosterAsync(
                        collegeId, userId, request);

                return Ok(new
                {
                    success = true,
                    message = "Duty roster retrieved successfully.",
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
        }
    }
}