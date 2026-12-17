using BTech.DTOs.Fees;
using BTech.Services.Fees;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/fee-finance/vendors")]
public sealed class FinanceVendorsController(FinanceVendorService service) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] FinanceVendorQuery query) =>
        Ok(new { success = true, data = await service.ListAsync(query) });

    [HttpGet("{vendorId:long}")]
    public async Task<IActionResult> Get(long vendorId) =>
        Ok(new { success = true, data = await service.GetAsync(vendorId) });

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] FinanceVendorWriteRequest request)
    {
        var data = await service.CreateAsync(request);
        return CreatedAtAction(nameof(Get), new { vendorId = data.VendorId }, new { success = true, data });
    }

    [HttpPut("{vendorId:long}")]
    public async Task<IActionResult> Update(long vendorId, [FromBody] FinanceVendorWriteRequest request) =>
        Ok(new { success = true, data = await service.UpdateAsync(vendorId, request) });
}
