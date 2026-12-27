using BTech.DTOs.Faculty;
using BTech.DTOs.Hod;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

/// <summary>
/// HOD read façade. It composes existing faculty and timetable workflows;
/// it does not duplicate or alter those module APIs.
/// </summary>
[ApiController]
[Route("api/v1/hod")]
[Authorize(Roles = "HOD")]
public sealed class HodController : ControllerBase
{
    private readonly IFacultyService _faculty;
    private readonly ITimetableService _timetable;
    private readonly IHodService _hod;

    public HodController(IFacultyService faculty, ITimetableService timetable, IHodService hod)
    {
        _faculty = faculty; _timetable = timetable; _hod = hod;
    }

    [HttpGet("faculty")]
    public async Task<IActionResult> Faculty([FromQuery] long departmentId,
        [FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 50,
        [FromQuery] string? search = null, [FromQuery] byte? status = 1)
    {
        if (departmentId <= 0 || pageNumber < 1 || pageSize is < 1 or > 100)
            return BadRequest(new { success = false, message = "Invalid HOD faculty query." });

        var collegeId = CollegeDataScope.Resolve(HttpContext);
        var result = await _faculty.GetFacultyListAsync(new FacultyListRequestDto
        {
            DepartmentId = departmentId, CollegeId = collegeId,
            PageNumber = pageNumber, PageSize = pageSize, Search = search, Status = status
        });
        return Ok(new { success = true, message = "Department faculty retrieved successfully.", data = result });
    }

    [HttpGet("faculty/{facultyId:long}/workload")]
    public async Task<IActionResult> FacultyWorkload(long facultyId)
    {
        if (facultyId <= 0) return BadRequest(new { success = false, message = "Invalid faculty ID." });
        var result = await _faculty.GetFacultyWorkloadAsync(facultyId);
        return result is null
            ? NotFound(new { success = false, message = "Faculty workload not found." })
            : Ok(new { success = true, message = "Faculty workload retrieved successfully.", data = result });
    }

    [HttpGet("timetable")]
    public async Task<IActionResult> Timetable([FromQuery] long? semesterId,
        [FromQuery] long? branchId, [FromQuery] long? sectionId,
        [FromQuery] long? facultyId, [FromQuery] string? dayOfWeek,
        [FromQuery] byte? published = 1)
    {
        var result = await _timetable.LegacyListAsync(semesterId, branchId, sectionId,
            facultyId, dayOfWeek, published, CollegeDataScope.Resolve(HttpContext), false);
        return Ok(new { success = true, message = "Department timetable retrieved successfully.", data = result });
    }

    [HttpGet("workspace")]
    public async Task<IActionResult> Workspace([FromQuery] long departmentId,
        [FromQuery] long? semesterId, [FromQuery] long? branchId,
        [FromQuery] long? sectionId, [FromQuery] string? dayOfWeek)
    {
        if (departmentId <= 0) return BadRequest(new { success = false, message = "Invalid department ID." });
        var collegeId = CollegeDataScope.Resolve(HttpContext);
        var faculty = await _faculty.GetFacultyListAsync(new FacultyListRequestDto
        {
            DepartmentId = departmentId, CollegeId = collegeId, PageNumber = 1, PageSize = 100, Status = 1
        });
        var timetable = await _timetable.LegacyListAsync(semesterId, branchId, sectionId,
            null, dayOfWeek, 1, collegeId, false);
        return Ok(new { success = true, message = "HOD workspace retrieved successfully.",
            data = new HodWorkspaceResponse { DepartmentId = departmentId, Faculty = faculty, Timetable = timetable } });
    }

    [HttpGet("reports")]
    public async Task<IActionResult> Reports([FromQuery] long departmentId)
        => Ok(new { success = true, data = await _hod.ListReportsAsync(CollegeDataScope.Resolve(HttpContext)!.Value, departmentId) });

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] long departmentId)
    {
        var collegeId = CollegeDataScope.Resolve(HttpContext)!.Value;
        var faculty = await _faculty.GetFacultyListAsync(new FacultyListRequestDto
        { DepartmentId = departmentId, CollegeId = collegeId, PageNumber = 1, PageSize = 1, Status = 1 });
        var reports = await _hod.ListReportsAsync(collegeId, departmentId);
        var requests = await _hod.ListRequestsAsync(collegeId, departmentId);
        return Ok(new { success = true, data = new HodDashboardDto
        { DepartmentId = departmentId, FacultyCount = (int)faculty.TotalRecords,
          PendingUpdates = requests.Count(x => (string?)x.status == "PENDING"),
          OpenReports = reports.Count(x => (string?)x.status != "CLOSED"), OpenRequests = requests.Count(x => (string?)x.status == "PENDING") } });
    }

    [HttpPost("reports")]
    public async Task<IActionResult> CreateReport(HodReportCreateDto request)
        => StatusCode(201, new { success = true, data = new { id = await _hod.CreateReportAsync(CollegeDataScope.Resolve(HttpContext)!.Value, CollegeDataScope.Actor(HttpContext), request) } });

    [HttpGet("faculty-requests")]
    public async Task<IActionResult> Requests([FromQuery] long departmentId)
        => Ok(new { success = true, data = await _hod.ListRequestsAsync(CollegeDataScope.Resolve(HttpContext)!.Value, departmentId) });

    [HttpPost("faculty-requests")]
    public async Task<IActionResult> CreateRequest(HodFacultyRequestCreateDto request)
        => StatusCode(201, new { success = true, data = new { id = await _hod.CreateRequestAsync(CollegeDataScope.Resolve(HttpContext)!.Value, CollegeDataScope.Actor(HttpContext), request) } });

    [HttpPatch("faculty-requests/{requestId:long}/review")]
    public async Task<IActionResult> ReviewRequest(long requestId, HodReviewDto request)
    {
        await _hod.ReviewRequestAsync(CollegeDataScope.Resolve(HttpContext)!.Value, CollegeDataScope.Actor(HttpContext), requestId, request);
        return Ok(new { success = true, message = "Faculty request reviewed successfully." });
    }
}
