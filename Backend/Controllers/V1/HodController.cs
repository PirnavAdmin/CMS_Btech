using BTech.DTOs.Faculty;
using BTech.DTOs.Hod;
using BTech.DTOs.Rooms;
using BTech.DTOs.TimetableManagement;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace BTech.Controllers.V1;

[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ApiController]
[Route("api/v1/hod")]
[Authorize(Roles = "HOD")]
public sealed class HodController : ControllerBase
{
    private readonly IFacultyService _faculty;
    private readonly ITimetableService _timetable;
    private readonly IHodService _hod;
    private readonly IRoomManagementService _rooms;

    public HodController(IFacultyService faculty, ITimetableService timetable, IHodService hod, IRoomManagementService rooms)
    {
        _faculty = faculty; _timetable = timetable; _hod = hod; _rooms = rooms;
    }

    [HttpGet("my-departments")]
    public async Task<IActionResult> MyDepartments(CancellationToken ct)
        => Ok(new { success = true, message = "HOD department mapping retrieved successfully.", data = await _hod.MyDepartmentsAsync(ct) });

    [HttpGet("faculty")]
    public async Task<IActionResult> Faculty([FromQuery] long departmentId,
        [FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 50,
        [FromQuery] string? search = null, [FromQuery] byte? status = 1)
    {
        if (departmentId <= 0 || pageNumber < 1 || pageSize is < 1 or > 100)
            return BadRequest(new { success = false, message = "Invalid HOD faculty query." });

        await _hod.BranchesAsync(departmentId,null,HttpContext.RequestAborted);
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
        await _hod.BranchesAsync(null,facultyId,HttpContext.RequestAborted);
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
        var branches = await _hod.BranchesAsync(null,facultyId,HttpContext.RequestAborted);
        var result = await _timetable.LegacyListAsync(semesterId, branchId, sectionId,
            facultyId, dayOfWeek, published, CollegeDataScope.Resolve(HttpContext), false);
        return Ok(new { success = true, message = "Department timetable retrieved successfully.", data = result.Where(row=>branches.Contains(row.BranchId)) });
    }

    [HttpPost("timetable/entries")]
    public async Task<IActionResult> AssignTimetableEntry([FromBody] CreateTimetableEntryRequest request)
    {
        await _hod.ValidateTimetableAssignmentAsync(request.TimetableId, request.SectionId, request.FacultyId, HttpContext.RequestAborted);
        var rows = await _timetable.LegacyCreateEntryAsync(request, ActorUserId(), CollegeDataScope.Resolve(HttpContext), false);
        return StatusCode(StatusCodes.Status201Created, new { success = true, message = "Timetable entry created successfully.", data = rows });
    }

    [HttpGet("rooms")]
    public async Task<IActionResult> Rooms(CancellationToken ct)
    {
        var department = await CurrentDepartmentAsync(ct);
        var collegeId = CollegeDataScope.Resolve(HttpContext);
        if (collegeId is not > 0) return Unauthorized(new { success = false, message = "A college assignment is required to view department rooms." });
        var rooms = await _rooms.GetRoomsAsync(collegeId.Value, null, null, null, null);
        var scoped = rooms.Where(room => string.Equals(room.Department, department.DepartmentName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(room.Department, "General / Shared", StringComparison.OrdinalIgnoreCase)).ToArray();
        return Ok(new { success = true, message = "Department rooms retrieved successfully.", data = scoped });
    }

    [HttpPost("rooms")]
    public async Task<IActionResult> CreateRoom([FromBody] SaveRoomRequest request, CancellationToken ct)
    {
        var department = await CurrentDepartmentAsync(ct);
        request.Department = department.DepartmentName;
        var collegeId = CollegeDataScope.Resolve(HttpContext);
        if (collegeId is not > 0) return Unauthorized(new { success = false, message = "A college assignment is required to create a room." });
        request.CollegeId = collegeId;
        var room = await _rooms.CreateRoomAsync(collegeId.Value, request, ActorUserId());
        return CreatedAtAction(nameof(Rooms), new { }, new { success = true, message = "Department room created successfully.", data = room });
    }

    private async Task<HodDepartmentDto> CurrentDepartmentAsync(CancellationToken ct)
    {
        var departments = await _hod.MyDepartmentsAsync(ct);
        if (departments.Count != 1)
            throw new UnauthorizedAccessException(departments.Count == 0
                ? "Your HOD account is not mapped to an active department."
                : "Your HOD account has multiple department mappings. Ask Admin to confirm the department assignment.");
        return departments[0];
    }

    private long? ActorUserId()
    {
        var rawUserId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return long.TryParse(rawUserId, out var parsedUserId) && parsedUserId > 0 ? parsedUserId : null;
    }

    [HttpGet("workspace")]
    public async Task<IActionResult> Workspace([FromQuery] long departmentId,
        [FromQuery] long? semesterId, [FromQuery] long? branchId,
        [FromQuery] long? sectionId, [FromQuery] string? dayOfWeek)
    {
        if (departmentId <= 0) return BadRequest(new { success = false, message = "Invalid department ID." });
        var collegeId = CollegeDataScope.Resolve(HttpContext);
        var branches = await _hod.BranchesAsync(departmentId,null,HttpContext.RequestAborted);
        var faculty = await _faculty.GetFacultyListAsync(new FacultyListRequestDto
        {
            DepartmentId = departmentId, CollegeId = collegeId, PageNumber = 1, PageSize = 100, Status = 1
        });
        var timetable = await _timetable.LegacyListAsync(semesterId, branchId, sectionId,
            null, dayOfWeek, 1, collegeId, false);
        return Ok(new { success = true, message = "HOD workspace retrieved successfully.",
            data = new HodWorkspaceResponse { DepartmentId = departmentId, Faculty = faculty, Timetable = timetable.Where(row=>branches.Contains(row.BranchId)).ToArray() } });
    }

    [HttpGet("reports")]
    public async Task<IActionResult> Reports([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Reports,query,ct) });

    [HttpGet("faculty-requests")]
    public async Task<IActionResult> Requests([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Requests,query,ct) });

    [HttpGet("students")]
    public async Task<IActionResult> Students([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Students,query,ct) });

    [HttpGet("follow-ups")]
    public async Task<IActionResult> FollowUps([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.FollowUps,query,ct) });

    [HttpGet("attendance")]
    public async Task<IActionResult> Attendance([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Attendance,query,ct) });

    [HttpGet("exam-coordination")]
    public async Task<IActionResult> Exams([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Exams,query,ct) });

    [HttpGet("academic-reviews")]
    public async Task<IActionResult> AcademicReviews([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.AcademicReviews,query,ct) });

    [HttpGet("academic-snapshot")]
    public async Task<IActionResult> Snapshot([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Snapshot,query,ct) });

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.DashboardAsync(query,ct) });

    [HttpPost("reports")]
    public async Task<IActionResult> CreateReport(HodReportCreateDto request,CancellationToken ct)
        => StatusCode(201,new { success=true,data=new { id=await _hod.CreateReportAsync(request,ct) } });

    [HttpPost("faculty-requests")]
    public async Task<IActionResult> CreateRequest(HodFacultyRequestCreateDto request,CancellationToken ct)
        => StatusCode(201,new { success=true,data=new { id=await _hod.CreateRequestAsync(request,ct) } });

    [HttpPost("follow-ups")]
    public async Task<IActionResult> Advise(HodAdvisingInput request,CancellationToken ct)
        => StatusCode(201,new { success=true,data=new { id=await _hod.AdviseAsync(request,ct) } });

    [HttpPatch("follow-ups/{id:long:min(1)}/close")]
    public async Task<IActionResult> Close(long id,HodNote note,CancellationToken ct)
    {
        await _hod.ChangeAsync(new HodChange(HodAction.Close,id,note.Message,""),ct);
        return Ok(new {success=true});
    }

    [HttpPatch("faculty-requests/{requestId:long:min(1)}/review")]
    public async Task<IActionResult> ReviewRequest(long requestId,HodReviewDto request,CancellationToken ct)
    {
        await _hod.ChangeAsync(new HodChange(HodAction.Review,requestId,request.Remarks??"",request.Status),ct);
        return Ok(new {success=true,message="Faculty request reviewed successfully."});
    }
}

[ApiController,Authorize,Route("api/v1/hod")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class HodInboxController(IHodService _hod) : ControllerBase
{
    [Authorize(Roles="FACULTY")]
    [HttpGet("faculty-inbox")]
    public async Task<IActionResult> Inbox([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.Inbox,query,ct) });

    [Authorize(Roles="COLLEGE_ADMIN")]
    [HttpGet("admin-reports")]
    public async Task<IActionResult> AdminReports([FromQuery] HodListQuery query,CancellationToken ct)
        => Ok(new { success=true,data=await _hod.ListAsync(HodList.AdminReports,query,ct) });

    [Authorize(Roles="FACULTY")]
    [HttpPatch("faculty-inbox/{id:long:min(1)}/response")]
    public async Task<IActionResult> Respond(long id,HodNote note,CancellationToken ct)
    {
        await _hod.ChangeAsync(new HodChange(HodAction.Respond,id,note.Message,""),ct);
        return Ok(new {success=true});
    }

    [Authorize(Roles="COLLEGE_ADMIN")]
    [HttpPatch("admin-reports/{id:long:min(1)}/reply")]
    public async Task<IActionResult> Reply(long id,HodNote note,CancellationToken ct)
    {
        await _hod.ChangeAsync(new HodChange(HodAction.Reply,id,note.Message,""),ct);
        return Ok(new {success=true});
    }

}
