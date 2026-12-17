using BTech.DTOs.Fees;
using BTech.Services.Fees;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/fee-assignments/concessions")]
public sealed class FeeConcessionsController(FeeConcessionService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] FeeConcessionQuery query)
    {
        var data = await service.ListAsync(query);
        return Ok(new { success = true, data });
    }
}
