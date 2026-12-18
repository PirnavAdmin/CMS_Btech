using System.Text.Json;
using System.Text.Json.Nodes;
using BTech.Data;
using BTech.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1.AdditionalModules;

[ApiController, Authorize, Route("api/v1/grade-policies")]
public sealed class GradePoliciesController(ApplicationDbContext db)
    : AdditionalApiControllerBase(new AdditionalApiStore(db))
{
    private const string Resource = "grade-policies";

    [HttpGet]
    public Task<IActionResult> GetAll() => List(Resource);

    [HttpGet("{id:long}")]
    public Task<IActionResult> GetById(long id) => Get(Resource, id);

    [HttpPost]
    public Task<IActionResult> Create([FromBody] JsonElement body)
    {
        return Create(Resource, ValidateForPublishing(body));
    }

    [HttpPut("{id:long}")]
    public Task<IActionResult> UpdateById(long id, [FromBody] JsonElement body)
    {
        return Update(Resource, id, ValidateForPublishing(body));
    }

    private JsonElement ValidateForPublishing(JsonElement body)
    {
        if (!new[] { "SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "HOD" }
            .Any(role => CollegeDataScope.HasRole(HttpContext, role)))
            throw new ContractException(403, "GRADE_ADMIN_REQUIRED",
                "An academic administrator must change official grade rules.");

        PublicationGradePolicy.ReadAcademicYear(body);
        PublicationGradePolicy.ReadBands(body);

        var approvedPolicy = JsonNode.Parse(body.GetRawText())!.AsObject();
        approvedPolicy["applyToPublishing"] = true;
        return JsonSerializer.SerializeToElement(approvedPolicy);
    }
}
