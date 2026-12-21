using BTech.DTOs.Fees;
using BTech.Services.Fees;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BTech.Controllers.V1;

[ApiController, Authorize, Route("api/v1/fee-accounting")]
public sealed class AccountingController(AccountingService service) : ControllerBase
{
    private async Task<IActionResult> Submit(AccountingSubmission body) =>
        StatusCode(201, new { success=true, data=await service.Submit(body) });

    private async Task<IActionResult> List(string register, AccountingPage page) =>
        Ok(new { success=true, data=await service.Register(register,page) });

    [HttpGet("workflows")]
    public async Task<IActionResult> Workflows() => Ok(new {success=true,data=await service.Workflows()});
    [HttpPost("workflows")]
    public async Task<IActionResult> Draft(WorkflowInput input) => Ok(new {success=true,data=await service.Change(input,true)});
    [HttpPut("workflows")]
    public async Task<IActionResult> Transition(WorkflowInput input) => Ok(new {success=true,data=await service.Change(input,false)});
    [HttpPost("files"),RequestSizeLimit(3000000)]
    public async Task<IActionResult> Upload(FinanceFile input) => Ok(new {success=true,data=await service.Upload(input)});
    [HttpGet("files/{id:long}")]
    [ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
    public async Task<IActionResult> Download(long id) => Ok(new {success=true,data=await service.Download(id)});

    [HttpGet("periods")]
    public Task<IActionResult> Periods([FromQuery] AccountingPage page) => List("periods",page);

    [HttpPost("periods")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Period([FromBody] PeriodSubmission body) => Submit(body);

    [HttpGet("accounts")]
    public Task<IActionResult> Accounts([FromQuery] AccountingPage page) => List("accounts",page);

    [HttpPost("accounts")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Account([FromBody] AccountSubmission body) => Submit(body);

    [HttpGet("funds")]
    public Task<IActionResult> Funds([FromQuery] AccountingPage page) => List("funds",page);

    [HttpPost("funds")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Fund([FromBody] AccountingSubmission body) => Submit(body);

    [HttpGet("budgets")]
    public Task<IActionResult> Budgets([FromQuery] AccountingPage page) => List("budgets",page);

    [HttpPost("budgets")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Budget([FromBody] BudgetSubmission body) => Submit(body);

    [HttpGet("journals")]
    public Task<IActionResult> Journals([FromQuery] AccountingPage page) => List("journals",page);

    [HttpPost("journals")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Journal([FromBody] JournalSubmission body) => Submit(body);

    [HttpGet("investments")]
    public Task<IActionResult> Investments([FromQuery] AccountingPage page) => List("investments",page);

    [HttpPost("investments")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Investment([FromBody] InvestmentSubmission body) => Submit(body);

    [HttpGet("observations")]
    public Task<IActionResult> Observations([FromQuery] AccountingPage page) => List("observations",page);

    [HttpPost("observations")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status201Created)]
    public Task<IActionResult> Observation([FromBody] ObservationSubmission body) => Submit(body);

    [HttpPut("records/{id:long}/decision")]
    [ProducesResponseType(typeof(AccountingChangeResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> Decide(long id,[FromBody] AccountingDecision body) =>
        Ok(new { success=true, data=await service.Decide(id,body) });

    [HttpGet("records/{id:long}/history")]
    public async Task<IActionResult> History(long id) =>
        Ok(new { success=true, data=await service.History(id) });

    [HttpGet("journals/{id:long}/lines")]
    public async Task<IActionResult> Lines(long id) =>
        Ok(new { success=true, data=await service.Lines(id) });

    [HttpGet("reports/general-ledger")]
    public async Task<IActionResult> GeneralLedger([FromQuery] long periodId,[FromQuery] long? accountId,
        [FromQuery] AccountingPage page) =>
        Ok(new { success=true, data=await service.Report("general-ledger",periodId,accountId,page) });

    [HttpGet("reports/trial-balance")]
    public async Task<IActionResult> TrialBalance([FromQuery] long periodId) =>
        Ok(new { success=true, data=await service.Report("trial-balance",periodId) });

    [HttpGet("reports/income-expenditure")]
    public async Task<IActionResult> IncomeExpenditure([FromQuery] long periodId) =>
        Ok(new { success=true, data=await service.Report("income-expenditure",periodId) });

    [HttpGet("reports/balance-sheet")]
    public async Task<IActionResult> BalanceSheet([FromQuery] long periodId) =>
        Ok(new { success=true, data=await service.Report("balance-sheet",periodId) });

    [HttpGet("reports/cash-flow")]
    public async Task<IActionResult> CashFlow([FromQuery] long periodId) =>
        Ok(new { success=true, data=await service.Report("cash-flow",periodId) });
}
