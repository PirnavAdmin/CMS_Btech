using BTech.DTOs.Fees;
using BTech.Middleware;
using BTech.Repositories.Implementations;
using Session = BTech.Repositories.Implementations.AccountingRepository.Session;

namespace BTech.Services.Fees;

public sealed partial class AccountingService(AccountingRepository repository, IHttpContextAccessor accessor)
{
    private Task<object> Run(string action, string permission, Func<Session,Task<object>> work)
    {
        var context = accessor.HttpContext!;
        var college = CollegeDataScope.Resolve(context, required:true);
        if (college is not > 0 || !StaffWorkspace.Authorized(context,"fees",action,college.Value))
            throw new ContractException(403,"ACCOUNTANT_REQUIRED","Accountant access required.");
        return repository.Run(college.Value,CollegeDataScope.Actor(context),permission,work,context.RequestAborted);
    }

    private static void Require(bool valid, string message, int status=400)
    {
        if (!valid) throw new ContractException(status,"ACCOUNTING_RULE",message);
    }

    private static bool Money(decimal value) => value > 0 && value <= 9999999999999999.99m && decimal.Round(value,2)==value;
    private static bool Date(DateTime value) => value.Year>=1000 && value.TimeOfDay==TimeSpan.Zero;

    public Task<object> Register(string kind,AccountingPage page) =>
        Run("view","view",s=>s.Register(kind,page));
    public Task<object> History(long id) => Run("view","view",s=>s.History(id));
    public Task<object> Lines(long id) => Run("view","view",s=>s.Lines(id));

    private static async Task WriteJournal(Session s,long id,JournalSubmission j)
    {
        Require(Date(j.EntryDate),"Invalid entry date.");
        await OpenPeriod(s,j.PeriodId);
        Require(j.Lines.All(l=>l != null && l.AccountId>0 && l.BudgetId is not <=0 &&
            ((Money(l.Debit) && l.Credit==0) || (Money(l.Credit) && l.Debit==0)) &&
            l.FlowClass!=""),"Each line requires a valid account and exactly one positive debit or credit.");
        Require(j.Lines.Sum(l=>l.Debit)==j.Lines.Sum(l=>l.Credit) &&
            j.Lines.Select(l=>l.AccountId).Distinct().Count()>1,"Balance debits and credits across at least two accounts.");
        await s.Execute("""
            INSERT INTO acct_journals(college_id,id,period_id,entry_date) VALUES(@college,@id,@PeriodId,@EntryDate)
            """,new {id,j.PeriodId,j.EntryDate});
        int lineNo=0;
        foreach (var l in j.Lines)
            await s.Execute("""
                INSERT INTO acct_lines(college_id,journal_id,line_no,account_id,debit,credit,budget_id,flow_class)
                VALUES(@college,@id,@number,@AccountId,@Debit,@Credit,@BudgetId,@FlowClass)
                """,new {id,number=++lineNo,l.AccountId,l.Debit,l.Credit,l.BudgetId,l.FlowClass});
        await s.Execute("CALL sp_acct_check_journal(@college,@id)",new {id});
    }

    private static async Task OpenPeriod(Session s,long periodId)
    {
        Require(await s.Count("""
            SELECT COUNT(*) FROM acct_records WHERE college_id=@college AND id=@periodId
            AND kind='periods' AND state='APPROVED'
            """,new {periodId})==1,"Select an open period.",409);
    }

    public Task<object> Submit(AccountingSubmission body) => Run("create","submit",async s =>
    {
        var kind = body switch
        {
            PeriodSubmission => "periods", AccountSubmission => "accounts", JournalSubmission => "journals",
            InvestmentSubmission => "investments", BudgetSubmission => "budgets", ObservationSubmission => "observations",
            _ => "funds"
        };
        var id = await s.Create(kind,body);
        switch (body)
        {
            case PeriodSubmission p:
                Require(Date(p.StartsOn) && Date(p.EndsOn) && p.StartsOn<=p.EndsOn,"Invalid fiscal dates.");
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_periods p JOIN acct_records r ON r.college_id=p.college_id AND r.id=p.id
                    WHERE p.college_id=@college AND r.state<>'REJECTED'
                      AND ((p.starts_on<=@EndsOn AND p.ends_on>=@StartsOn)
                        OR (r.state IN ('CLOSED','CLOSING') AND p.ends_on>=@StartsOn))
                    """,new {p.StartsOn,p.EndsOn})==0,"Period overlaps existing dates or precedes a lock.",409);
                await s.Execute("INSERT INTO acct_periods(college_id,id,starts_on,ends_on) VALUES(@college,@id,@StartsOn,@EndsOn)",
                    new {id,p.StartsOn,p.EndsOn});
                break;
            case AccountSubmission a:
                Require(!a.IsCash || a.Category=="ASSET","Only assets can be cash accounts.");
                await s.Execute("INSERT INTO acct_accounts(college_id,id,category,is_cash) VALUES(@college,@id,@Category,@IsCash)",
                    new {id,a.Category,a.IsCash});
                break;
            case InvestmentSubmission i:
                Require(Money(i.Principal) && Date(i.StartsOn) &&
                    (i.MaturesOn is DateTime end ? Date(end) && end>i.StartsOn : i.Instrument=="OTHER"),
                    "Invalid principal, placement date or maturity.");
                await s.Execute("""
                    INSERT INTO acct_investments(college_id,id,institution,instrument,principal,starts_on,matures_on)
                    VALUES(@college,@id,@Institution,@Instrument,@Principal,@StartsOn,@MaturesOn)
                    """,new {id,i.Institution,i.Instrument,i.Principal,i.StartsOn,i.MaturesOn});
                break;
            case ObservationSubmission o:
                Require(Date(o.DueOn) && await s.Count("""
                    SELECT COUNT(*) FROM users u JOIN acct_access g ON g.user_id=u.user_id AND g.college_id=u.college_id
                    WHERE u.user_id=@OwnerId AND u.college_id=@college AND u.status=1 AND u.deleted_at IS NULL AND g.can_submit=1
                    """,new {o.OwnerId})==1,"Invalid date or owner.");
                await s.Execute("""
                    INSERT INTO acct_observations(college_id,id,owner_id,due_on,evidence_ref)
                    VALUES(@college,@id,@OwnerId,@DueOn,@EvidenceRef)
                    """,new {id,o.OwnerId,o.DueOn,o.EvidenceRef});
                break;
            case BudgetSubmission b:
                Require(Money(b.Allocation),"Invalid allocation.");
                await OpenPeriod(s,b.PeriodId);
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_accounts a
                    JOIN acct_records r ON r.college_id=a.college_id AND r.id=a.id
                    JOIN acct_records f ON f.college_id=a.college_id AND f.id=@FundId
                    WHERE a.college_id=@college AND a.id=@AccountId AND a.category='EXPENSE'
                    AND r.state='APPROVED' AND f.kind='funds' AND f.state='APPROVED'
                    """,new {b.FundId,b.AccountId})==1,"Approved fund and expense account required.");
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_budgets b JOIN acct_records r ON r.college_id=b.college_id AND r.id=b.id
                    WHERE b.college_id=@college AND b.period_id=@PeriodId AND b.fund_id=@FundId
                    AND b.account_id=@AccountId AND r.state<>'REJECTED'
                    """,new {b.PeriodId,b.FundId,b.AccountId})==0,"Allocation already exists.",409);
                await s.Execute("""
                    INSERT INTO acct_budgets(college_id,id,period_id,fund_id,account_id,allocation)
                    VALUES(@college,@id,@PeriodId,@FundId,@AccountId,@Allocation)
                    """,new {id,b.PeriodId,b.FundId,b.AccountId,b.Allocation});
                break;
            case JournalSubmission j:
                await WriteJournal(s,id,j);
                break;
        }
        return await s.RecordEvent(id,"SUBMITTED","SUBMIT",body.Description);
    });

    public Task<object> Decide(long id, AccountingDecision body)
    {
        var submit = body.Action is "REQUEST_CLOSE" or "RESOLVE";
        return Run("edit",submit ? "submit" : "review",async s =>
        {
            var r = await s.CurrentRecord(id);
            Require(body.Version==r.Version,"Stale record. Refresh before deciding.",409);
            var actor = CollegeDataScope.Actor(accessor.HttpContext!);
            if (!submit) Require(actor!=r.LastActor,"Independent review required.",403);
            var state = (r.Kind,r.State,body.Action) switch
            {
                ("journals","SUBMITTED","APPROVE") => "POSTED",
                (_,"SUBMITTED","APPROVE") => "APPROVED",
                (_,"SUBMITTED","REJECT") => "REJECTED",
                ("periods","APPROVED","REQUEST_CLOSE") => "CLOSING",
                ("observations","APPROVED","RESOLVE") => "RESOLVED",
                ("periods","CLOSING","CLOSE") or ("observations","RESOLVED","CLOSE") => "CLOSED",
                ("periods","CLOSING","RETURN") or ("observations","RESOLVED","RETURN") => "APPROVED",
                _ => throw new ContractException(409,"ACCOUNTING_STATE","Invalid transition.")
            };
            if (state=="POSTED") await s.Execute("CALL sp_acct_check_journal(@college,@id)",new {id});
            if (state=="CLOSING")
            {
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_periods p JOIN acct_records r ON r.college_id=p.college_id AND r.id=p.id
                    JOIN acct_periods target ON target.college_id=p.college_id AND target.id=@id
                    WHERE p.college_id=@college AND p.ends_on<target.starts_on AND r.state NOT IN ('CLOSED','REJECTED')
                    """,new {id})==0,"Close earlier periods first.",409);
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_records r
                    LEFT JOIN acct_journals j ON j.college_id=r.college_id AND j.id=r.id
                    LEFT JOIN acct_budgets b ON b.college_id=r.college_id AND b.id=r.id
                    WHERE r.college_id=@college AND r.state='SUBMITTED' AND (j.period_id=@id OR b.period_id=@id)
                    """,new {id})==0,"Decide pending journals and budgets first.",409);
            }
            if (state=="RESOLVED")
                Require(await s.Count("SELECT COUNT(*) FROM acct_observations WHERE college_id=@college AND id=@id AND owner_id=@actor",
                    new {id})==1,"Only the assigned owner may submit corrective action.",403);
            return await s.RecordEvent(id,state,body.Action,body.Note.Trim());
        });
    }

    public Task<object> Report(string report,long periodId,long? accountId=null,AccountingPage? page=null) =>
        Run("view","view",async s =>
        {
            Require(periodId>0 && accountId is not <=0,"Positive period and account IDs required.");
            var period = await s.CurrentRecord(periodId);
            Require(period.Kind=="periods" && period.State is "APPROVED" or "CLOSING" or "CLOSED",
                "An approved fiscal period is required.",409);
            if (report=="general-ledger")
            {
                if (accountId.HasValue)
                    Require(await s.Count("""
                        SELECT COUNT(*) FROM acct_records WHERE college_id=@college AND id=@accountId
                        AND kind='accounts' AND state='APPROVED'
                        """,new {accountId})==1,"Account not found.",404);
                return await s.Ledger(periodId,accountId,page ?? new AccountingPage());
            }
            Require(accountId==null,"Account filters apply only to general ledger.");
            var rows = await s.Balances(periodId);
            decimal Net(string category) => rows.Where(x=>x.Category==category).Sum(x=>x.Closing);
            decimal Movement(string category) => rows.Where(x=>x.Category==category).Sum(x=>x.Debit-x.Credit);
            var income = -Movement("INCOME");
            var expenditure = Movement("EXPENSE");
            var cash = rows.Where(x=>x.IsCash).ToList();
            var operating = cash.Sum(x=>x.Operating);
            var investing = cash.Sum(x=>x.Investing);
            var financing = cash.Sum(x=>x.Financing);
            var accumulatedResult = -Net("INCOME")-Net("EXPENSE");
            object statement = report switch
            {
                "trial-balance" => new { rows, debit=rows.Sum(x=>x.Debit), credit=rows.Sum(x=>x.Credit),
                    openingDebit=rows.Sum(x=>Math.Max(x.Opening,0)), openingCredit=rows.Sum(x=>Math.Max(-x.Opening,0)),
                    closingDebit=rows.Sum(x=>Math.Max(x.Closing,0)), closingCredit=rows.Sum(x=>Math.Max(-x.Closing,0)) },
                "income-expenditure" => new { income,expenditure,surplus=income-expenditure,
                    rows=rows.Where(x=>x.Category is "INCOME" or "EXPENSE") },
                "balance-sheet" => new { assets=Net("ASSET"), liabilities=-Net("LIABILITY"),
                    equity=-Net("EQUITY"),accumulatedResult,rows=rows.Where(x=>x.Category is "ASSET" or "LIABILITY" or "EQUITY") },
                "cash-flow" => new { opening=cash.Sum(x=>x.Opening),operating,investing,financing,
                    netChange=operating+investing+financing,closing=cash.Sum(x=>x.Closing),rows=cash },
                _ => throw new ContractException(404,"REPORT","Unknown accounting report.")
            };
            return new {periodId,currencyCode=s.Currency,periodState=period.State,hasPostings=rows.Count>0,statement};
        });
}
