using BTech.DTOs.Faculty;
using BTech.DTOs.Hod;
using BTech.Services;
using BTech.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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

    public HodController(IFacultyService faculty, ITimetableService timetable, IHodService hod)
    {
        _faculty = faculty; _timetable = timetable; _hod = hod;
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
