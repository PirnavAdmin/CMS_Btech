using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Security.Cryptography;
using BTech.DTOs.Fees;
using Session = BTech.Repositories.Implementations.AccountingRepository.Session;

namespace BTech.Services.Fees;

public sealed class WorkflowInput
{
    public long Id {get;set;}
    public int Revision {get;set;}
    public string Action {get;set;} = "SAVE";
    public FinanceEntry? Entry {get;set;}
}

public sealed class FinanceEntry : AccountingSubmission
{
    [Required] public string Kind {get;set;} = "";
    public decimal Amount {get;set;}
    public decimal Residual {get;set;}
    public decimal? Rate {get;set;}
    public int Life {get;set;}
    public long Parent {get;set;}
    public long Link {get;set;}
    public long Period {get;set;}
    public long Debit {get;set;}
    public long Credit {get;set;}
    public DateTime Date {get;set;}
    public DateTime? End {get;set;}
    [StringLength(120)] public string Category {get;set;} = "";
    [StringLength(120)] public string Reference {get;set;} = "";
    [StringLength(120)] public string Location {get;set;} = "";
    [StringLength(120)] public string Department {get;set;} = "";
    [StringLength(120)] public string Custodian {get;set;} = "";
}

public sealed record FinanceFile(long WorkflowId,[Required] string Filename,[Required] byte[] Content);

public sealed partial class AccountingService
{
    private sealed class Item
    {
        public long Id {get;set;}
        public string State {get;set;} = "";
        public long Creator {get;set;}
        public long? Reviewer {get;set;}
        public long? Approver {get;set;}
        public long? JournalId {get;set;}
        public int Revision {get;set;}
        public FinanceEntry Entry {get;set;} = new();
        [System.Text.Json.Serialization.JsonIgnore]
        public string Payload {set => Entry=JsonSerializer.Deserialize<FinanceEntry>(value)!;}
    }
    private static Task<List<Item>> Items(Session s) => s.Rows<Item>("""
        SELECT id,state,creator,reviewer,approver,revision,journal_id JournalId,payload
        FROM acct_workflows WHERE college_id=@college ORDER BY id DESC
        """);

    public Task<object> Workflows() => Run("view","view",async s=>new {
        s.Access, s.Currency, items=await Items(s),
        events=await s.Rows<dynamic>("SELECT workflow_id workflowId,actor,action_name action,recorded_at recordedAt FROM acct_workflow_events WHERE college_id=@college ORDER BY id DESC"),
        files=await s.Rows<dynamic>("SELECT id,workflow_id workflowId,filename,sha256,uploaded_at uploadedAt FROM acct_workflow_files WHERE college_id=@college ORDER BY id DESC")
    });

    private static Task<int> Log(Session s,long id,string action) => s.Execute("""
        INSERT INTO acct_workflow_events(college_id,workflow_id,actor,action_name,snapshot)
        SELECT @college,id,@actor,@action,payload FROM acct_workflows WHERE college_id=@college AND id=@id
        """,new {id,action});

    public Task<object> Upload(FinanceFile file) => Run("create","submit",async s=>{
        Require(file.Content.Length is > 8 and <= 2097152 && file.Content.AsSpan().StartsWith("%PDF-"u8)
            && System.Text.RegularExpressions.Regex.IsMatch(file.Filename,@"\A[A-Za-z0-9_ -]{1,110}\.pdf\z"),
            "Use a PDF up to 2 MiB with a simple filename.");
        Require(await s.Count("SELECT COUNT(*) FROM acct_workflows WHERE college_id=@college AND id=@WorkflowId AND creator=@actor AND state='DRAFT'",new {file.WorkflowId})==1,"Own draft required.",403);
        var id=await s.Insert("""
            INSERT INTO acct_workflow_files(college_id,workflow_id,filename,content,sha256,uploaded_by)
            VALUES(@college,@WorkflowId,@Filename,@Content,@hash,@actor)
            """,new {file.WorkflowId,file.Filename,file.Content,hash=Convert.ToHexString(SHA256.HashData(file.Content))});
        await Log(s,file.WorkflowId,"UPLOAD-"+id);
        return new {id};
    });

    public Task<object> Download(long id) => Run("view","view",async s=>{
        var file=(await s.Rows<FinanceFile>("SELECT workflow_id WorkflowId,filename Filename,content Content FROM acct_workflow_files WHERE college_id=@college AND id=@id",new {id})).SingleOrDefault()
            ?? throw new ContractException(404,"FILE","File unavailable.");
        await Log(s,file.WorkflowId,"DOWNLOAD-"+id);
        return file;
    });

    public Task<object> Change(WorkflowInput input,bool create)
    {
        var prepare=input.Action is "SAVE" or "SUBMIT";
        return Run(create?"create":"edit",prepare?"submit":"review",async s=>{
            var actor=s.Access.UserId;
            var all=await Items(s);
            var id=input.Id;
            var current=all.Find(x=>x.Id==id);
            Require(create ? id==0 && input.Action=="SAVE" : current!=null && current.Revision==input.Revision,"Refresh the register.",409);
            if (!create) Require(prepare ? current!.Creator==actor : current!.Creator!=actor,"Independent review required.",403);
            var state=(current?.State,input.Action) switch {
                (null or "DRAFT","SAVE")=>"DRAFT",
                ("DRAFT","SUBMIT")=>"SUBMITTED",
                ("SUBMITTED","REVIEW")=>"REVIEWED",
                ("REVIEWED","APPROVE")=>"APPROVED",
                ("SUBMITTED" or "REVIEWED","REJECT")=>"REJECTED",
                _=>throw new ContractException(409,"STATE","Invalid workflow transition.")
            };
            var e=input.Action=="SAVE" ? input.Entry : current!.Entry;
            if(e==null || current!=null && e.Kind!=current.Entry.Kind) throw new ContractException(400,"ENTRY","Entry required.");
            Require(e.Description.Trim().Length>0 && e.Code.Trim().Length>0,"Enter code and description.");
            long? journal=null;
            if(state!="REJECTED") journal=await ValidateEntry(s,e,all.Where(x=>x.State=="APPROVED").ToList(),state,actor,current?.Creator??actor);
            var payload=JsonSerializer.Serialize(e);
            if(create) id=await s.Insert("""
                INSERT INTO acct_workflows(college_id,currency_code,kind,code,payload,state,creator)
                VALUES(@college,@Currency,@Kind,@Code,@payload,'DRAFT',@actor)
                """,new {s.Currency,e.Kind,e.Code,payload});
            else await s.Execute("""
                UPDATE acct_workflows SET payload=@payload,code=@Code,state=@state,revision=revision+1,
                reviewer=IF(@state='REVIEWED',@actor,reviewer),approver=IF(@state='APPROVED',@actor,NULL),journal_id=@journal
                WHERE college_id=@college AND id=@id
                """,new {payload,e.Code,state,journal,id});
            await Log(s,id,input.Action);
            return new {id,state,journal,revision=(current?.Revision??0)+1};
        });
    }

    private static async Task<long?> ValidateEntry(Session s,FinanceEntry e,List<Item> approved,string state,long actor,long creator)
    {
        Require(Date(e.Date) && e.Kind is "Asset" or "Disposal" or "Depreciation" or "Tax" or "Transaction" or "Deadline"
            or "Bank" or "Deposit" or "Statement" or "Match" or "Unmatch" or "Reverse" or "Expense" or "Claim" or "Payment"
            or "Grant" or "Release" or "Utilization","Invalid date or register.");
        if(e.Kind is not ("Disposal" or "Tax" or "Deadline" or "Bank" or "Match" or "Unmatch" or "Reverse" or "Depreciation"))
            Require(Money(e.Amount),"Enter a positive amount with at most two decimal places.");
        Item Parent(params string[] kinds) => approved.Find(x=>x.Id==e.Parent && kinds.Contains(x.Entry.Kind))
            ?? throw new ContractException(400,"PARENT","Select an approved source record.");
        var cancelled=approved.Where(x=>x.Entry.Kind=="Unmatch").Select(x=>x.Entry.Parent).ToHashSet();
        approved.RemoveAll(x=>x.Entry.Kind=="Match" && cancelled.Contains(x.Id));
        var peers=approved.Select(x=>x.Entry).Where(x=>x.Kind==e.Kind).ToList();
        var prior=peers.Where(x=>x.Parent==e.Parent).ToList();
        async Task Account(long account,string category,bool cash) =>
            Require(await s.Count("""
                SELECT COUNT(*) FROM acct_accounts a JOIN acct_records r ON a.college_id=r.college_id AND a.id=r.id
                WHERE a.college_id=@college AND a.id=@account AND r.state='APPROVED' AND a.category=@category AND a.is_cash=@cash
                """,new {account,category,cash})==1,"Check approved account and cash classification.");
        string? dr=null,cr=null;
        switch(e.Kind)
        {
            case "Asset":
                Require(e.Category.Trim().Length>0 && e.Reference=="STRAIGHT_LINE" && e.Life is >0 and <=600 &&
                    e.Residual>=0 && e.Residual==decimal.Round(e.Residual,2) && e.Amount-e.Residual>=e.Life*.01m,
                    "Choose straight line, useful life in equal periods and residual below cost.");
                return null;
            case "Disposal":
            case "Depreciation":
                var asset=Parent("Asset").Entry;
                var charges=approved.Where(x=>x.Entry.Kind=="Depreciation" && x.Entry.Parent==e.Parent).Select(x=>x.Entry).ToList();
                Require(e.Date>=asset.Date && charges.All(x=>x.Date<=e.Date) &&
                    !approved.Any(x=>x.Entry.Kind=="Disposal" && x.Entry.Parent==e.Parent),"Asset disposed or date out of sequence.",409);
                if(e.Kind=="Disposal") return null;
                Require(charges.Count<asset.Life && charges.All(x=>x.Period!=e.Period),"Already depreciated.",409);
                decimal Cumulative(int n)=>decimal.Round((asset.Amount-asset.Residual)*n/asset.Life,2,MidpointRounding.AwayFromZero);
                e.Amount=Cumulative(charges.Count+1)-Cumulative(charges.Count);
                await Account(e.Debit,"EXPENSE",false);
                await Account(e.Credit,"ASSET",false);
                break;
            case "Tax":
                Require(e.Category.Trim().Length>0 && e.Reference.Trim().Length>0 && e.Rate>=0 && e.End>=e.Date,"Enter classification, applicability, rate and effective dates.");
                return null;
            case "Transaction":
            case "Deadline":
                var tax=Parent("Tax").Entry;
                Require(e.Reference.Trim().Length>0 && (e.Kind=="Deadline" || e.Date>=tax.Date && e.Date<=tax.End),"Check reference and effective dates.");
                return null;
            case "Bank":
                await Account(e.Link,"ASSET",true);
                Require(peers.All(x=>x.Link!=e.Link),"Bank ledger already registered.",409);
                return null;
            case "Deposit":
                e.Debit=Parent("Bank").Entry.Link;
                Require(e.Credit!=e.Debit,"Choose a different cash account.");
                await Account(e.Credit,"ASSET",true);
                dr=cr="TRANSFER";
                break;
            case "Statement":
                Parent("Bank");
                Require(e.Category is "IN" or "OUT","Use IN or OUT.");
                return null;
            case "Unmatch":
                Parent("Match");
                Require(prior.Count==0,"Already unmatched.",409);
                return null;
            case "Match":
                var line=Parent("Statement").Entry;
                var bank=approved.Single(x=>x.Id==line.Parent).Entry.Link;
                Require(prior.Count==0 && peers.All(x=>x.Link!=e.Link || approved.Single(y=>y.Id==x.Parent).Entry.Parent!=line.Parent)
                    && !approved.Any(x=>x.Entry.Kind=="Reverse" && approved.Single(y=>y.Id==x.Entry.Parent).JournalId==e.Link),"Duplicate or reversed match.",409);
                Require(await s.Count("""
                    SELECT COUNT(*) FROM acct_lines l JOIN acct_records r ON r.college_id=l.college_id AND r.id=l.journal_id
                    WHERE l.college_id=@college AND l.journal_id=@Link AND l.account_id=@bank AND r.state='POSTED'
                    AND IF(@Category='IN',l.debit,l.credit)=@Amount
                    """,new {e.Link,bank,line.Category,line.Amount})==1,"Posted bank line must match direction and amount.");
                return null;
            case "Reverse":
                var deposit=Parent("Deposit");
                Require(prior.Count==0 && e.Date>=deposit.Entry.Date && !approved.Any(x=>x.Entry.Kind=="Match" && x.Entry.Link==deposit.JournalId),"Already reversed or matched.",409);
                e.Amount=deposit.Entry.Amount;
                e.Debit=deposit.Entry.Credit;
                e.Credit=deposit.Entry.Debit;
                dr=cr="TRANSFER";
                break;
            case "Expense":
            case "Claim":
                Require(peers.All(x=>x.Link!=e.Link),"Request already approved.",409);
                var query=e.Kind=="Expense" ?
                    "SELECT COUNT(*) FROM expense_requests WHERE expense_request_id=@Link" :
                    "SELECT COUNT(*) FROM staff_finance_requests WHERE request_id=@Link AND request_type='CLAIM'";
                Require(await s.Count(query+" AND college_id=@college AND status='REQUESTED' AND amount>=@Amount AND created_by=@creator",
                    new {e.Link,e.Amount,creator})==1,"Use your own open request within the requested amount.");
                return null;
            case "Payment":
                var claim=Parent("Expense","Claim");
                Require(creator!=claim.Approver && (state is "DRAFT" or "SUBMITTED" || actor!=claim.Creator && actor!=claim.Approver),
                    "A separate payment authorizer is required.",403);
                Require(e.Date>=claim.Entry.Date && prior.Sum(x=>x.Amount)+e.Amount<=claim.Entry.Amount,"Payment exceeds outstanding amount or predates approval.",409);
                await Account(e.Debit,"EXPENSE",false);
                await Account(e.Credit,"ASSET",true);
                Require(e.Category is "OPERATING" or "INVESTING" or "FINANCING","Choose cash flow classification.");
                cr=e.Category;
                break;
            case "Grant":
                Require((await s.CurrentRecord(e.Link)) is {Kind:"funds",State:"APPROVED"},"Choose an approved fund.");
                return null;
            case "Release":
            case "Utilization":
                var grant=Parent("Grant").Entry;
                var limit=grant.Amount;
                if(e.Kind=="Utilization")
                {
                    var payment=approved.Find(x=>x.Id==e.Link && x.Entry.Kind=="Payment");
                    Require(payment!=null && payment.Entry.Date<=e.Date && peers.Where(x=>x.Link==e.Link).Sum(x=>x.Amount)+e.Amount<=payment.Entry.Amount,"Check approved payment and unused amount.");
                    limit=approved.Where(x=>x.Entry.Kind=="Release" && x.Entry.Parent==e.Parent && x.Entry.Date<=e.Date).Sum(x=>x.Entry.Amount);
                }
                Require(e.Date>=grant.Date && prior.Sum(x=>x.Amount)+e.Amount<=limit,"Allocation or released amount exceeded.",409);
                return null;
        }
        await OpenPeriod(s,e.Period);
        Require(await s.Count("SELECT COUNT(*) FROM acct_periods WHERE college_id=@college AND id=@Period AND @Date BETWEEN starts_on AND ends_on",new {e.Period,e.Date})==1,"Date outside fiscal period.");
        if(state!="APPROVED") return null;
        var j=new JournalSubmission {Code="WF-"+Guid.NewGuid().ToString("N"),Description=e.Kind+" "+e.Code,
            EntryDate=e.Date,PeriodId=e.Period,Lines=new(){
                new(){AccountId=e.Debit,Debit=e.Amount,FlowClass=dr},
                new(){AccountId=e.Credit,Credit=e.Amount,FlowClass=cr}}};
        var id=await s.Create("journals",j);
        await WriteJournal(s,id,j);
        await s.RecordEvent(id,"POSTED","WORKFLOW",j.Description);
        return id;
    }
}
