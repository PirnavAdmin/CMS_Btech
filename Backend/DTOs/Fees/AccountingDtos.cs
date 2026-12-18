using System.ComponentModel.DataAnnotations;

namespace BTech.DTOs.Fees;

public sealed record AccountingChange(long Id, string State, long Version);
public sealed record AccountingChangeResponse(bool Success, AccountingChange Data);

public class AccountingSubmission
{
    [Required, RegularExpression(@"[A-Za-z0-9][A-Za-z0-9._/-]{0,63}")]
    public string Code { get; set; } = "";
    [Required, StringLength(500)] public string Description { get; set; } = "";
}

public sealed class PeriodSubmission : AccountingSubmission
{
    public DateTime StartsOn { get; set; }
    public DateTime EndsOn { get; set; }
}

public sealed class AccountSubmission : AccountingSubmission
{
    [Required, RegularExpression("ASSET|LIABILITY|EQUITY|INCOME|EXPENSE")]
    public string Category { get; set; } = "";
    public bool IsCash { get; set; }
}

public sealed class BudgetSubmission : AccountingSubmission
{
    public long PeriodId { get; set; }
    public long FundId { get; set; }
    public long AccountId { get; set; }
    public decimal Allocation { get; set; }
}

public sealed class JournalSubmission : AccountingSubmission
{
    public long PeriodId { get; set; }
    public DateTime EntryDate { get; set; }
    [Required, MinLength(2), MaxLength(200)]
    public List<AccountingLine> Lines { get; set; } = new();
}

public sealed class AccountingLine
{
    public long AccountId { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
    public long? BudgetId { get; set; }
    [RegularExpression("OPERATING|INVESTING|FINANCING|TRANSFER")]
    public string? FlowClass { get; set; }
}

public sealed class InvestmentSubmission : AccountingSubmission
{
    [Required, StringLength(150)] public string Institution { get; set; } = "";
    [Required, RegularExpression("FIXED_DEPOSIT|OTHER")] public string Instrument { get; set; } = "";
    public decimal Principal { get; set; }
    public DateTime StartsOn { get; set; }
    public DateTime? MaturesOn { get; set; }
}

public sealed class ObservationSubmission : AccountingSubmission
{
    public long OwnerId { get; set; }
    public DateTime DueOn { get; set; }
    [Required, StringLength(200)] public string EvidenceRef { get; set; } = "";
}

public sealed class AccountingDecision
{
    [Range(1, long.MaxValue)] public long Version { get; set; }
    [Required, RegularExpression("APPROVE|REJECT|REQUEST_CLOSE|RESOLVE|CLOSE|RETURN")]
    public string Action { get; set; } = "";
    [Required, StringLength(500)] public string Note { get; set; } = "";
}

public sealed class AccountingPage
{
    [Range(1, int.MaxValue)] public int Page { get; set; } = 1;
    [Range(1, 100)] public int PageSize { get; set; } = 25;
}

public sealed class AccountBalance
{
    public long AccountId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public bool IsCash { get; set; }
    public decimal Opening { get; set; }
    public decimal Debit { get; set; }
    public decimal Credit { get; set; }
    public decimal Closing => Opening + Debit - Credit;
    public decimal Operating { get; set; }
    public decimal Investing { get; set; }
    public decimal Financing { get; set; }
}
