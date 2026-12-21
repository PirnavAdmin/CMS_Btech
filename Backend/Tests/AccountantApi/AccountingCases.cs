using System.Text.Json;
using Dapper;
using MySqlConnector;

internal static class AccountingCases
{
    internal static async Task Run(Cases.Request api,MySqlConnection db,Action<long> identity,string pdf)
    {
        const string root="fee-accounting/";
        Task<JsonElement> Get(string path,int status=200) => api("GET",root+path,status);
        Task<JsonElement> Post(string path,object body,int status=201) => api("POST",root+path,status,body);
        static long Id(JsonElement record) => record.GetProperty("id").GetInt64();
        async Task<JsonElement> Decide(JsonElement record,string action="APPROVE",int status=200,long user=92)
        {
            identity(user);
            try
            {
                return await api("PUT",root+"records/"+Id(record)+"/decision",status,
                    new {action,version=record.GetProperty("version").GetInt64(),note="Reviewed evidence"});
            }
            finally {identity(90);}
        }
        async Task<long> Approve(string path,object body) => Id(await Decide(await Post(path,body)));
        static void Equal(JsonElement row,string field,decimal amount)
        {
            if (row.GetProperty(field).GetDecimal()!=amount) throw new Exception(field+" mismatch "+row);
        }

        identity(0);
        await Get("periods",401);
        identity(90);
        await Get("periods",403);
        await db.ExecuteAsync("INSERT INTO acct_access(college_id,user_id,can_submit,can_review) VALUES(118,90,1,1),(118,92,0,1)");
        await api("GET",root+"periods",403,null,119);
        await db.ExecuteAsync("UPDATE designations SET title='Receptionist'");
        await Get("periods",403);
        await db.ExecuteAsync("UPDATE designations SET title='Accountant'");
        await db.ExecuteAsync("""
            INSERT INTO acct_records(college_id,currency_code,kind,code,description,state,created_by)
            VALUES(119,'INR','accounts','OTHER','Foreign account','APPROVED',90);
            INSERT INTO acct_accounts(college_id,id,category)
            SELECT 119,id,'INCOME' FROM acct_records WHERE college_id=119;
            """);
        var foreign = await db.QuerySingleAsync<long>("SELECT id FROM acct_records WHERE college_id=119");
        await Get("records/"+foreign+"/history",404);
        Equal(await Get("accounts"),"totalCount",0);
        var fiscal = new {code="P1",description="First",startsOn="2026-01-01",endsOn="2026-01-31"};
        identity(92);
        await Post("periods",fiscal,403);
        var grants = (await Get("periods")).GetProperty("access");
        if (grants.GetProperty("canSubmit").GetBoolean() || !grants.GetProperty("canReview").GetBoolean() ||
            grants.GetProperty("userId").GetInt64()!=92) throw new Exception("Incorrect register permissions");
        identity(90);
        var pending = await Post("periods",fiscal);
        await db.ExecuteAsync("UPDATE acct_access SET can_review=0 WHERE user_id=92 AND college_id=118");
        await Decide(pending,"APPROVE",403);
        await db.ExecuteAsync("UPDATE acct_access SET can_review=1 WHERE user_id=92 AND college_id=118");
        await Decide(pending,"APPROVE",403,90);
        var open = await Decide(pending);
        await Decide(pending,"REJECT",409);
        long periodId = Id(open);
        await Post("periods",fiscal with {code="OVERLAP"},409);
        await Post("periods",fiscal,409);
        await Get("periods?pageSize=101",400);
        Equal(await Get("periods"),"totalCount",1);
        var cash = await Approve("accounts",new {code="BANK",description="Bank",category="ASSET",isCash=true});
        var income = await Approve("accounts",new {code="REV",description="Revenue",category="INCOME"});
        var expense = await Approve("accounts",new {code="COST",description="Cost",category="EXPENSE"});
        var fundId = await Approve("funds",new {code="OPS",description="Operations"});
        var budget = new {code="B1",description="Allocation",periodId,fundId,accountId=expense,allocation=100};
        await Post("budgets",budget with {accountId=income},400);
        var budgetId = await Approve("budgets",budget);
        var deposit = new {code="FD",description="Certificate",institution="Test",instrument="FIXED_DEPOSIT",
            principal=100,startsOn="2026-01-02",maturesOn="2027-01-02"};
        await Post("investments",deposit with {maturesOn="2025-01-02"},400);
        await Approve("investments",deposit);
        Equal(await Get("investments"),"totalCount",1);
        var observation = await Decide(await Post("observations",new {code="A1",description="Review",ownerId=90,
            dueOn="2026-01-30",evidenceRef="DOC"}));
        var resolved = await Decide(observation,"RESOLVE",200,90);
        await Decide(resolved,"CLOSE");
        if ((await Get("records/"+Id(resolved)+"/history")).GetArrayLength()!=4) throw new Exception("Audit history");

        var receipt = new {code="J1",description="Receipt",periodId,entryDate="2026-01-05",
            lines=new object[] {new {accountId=cash,debit=125.25m,flowClass="OPERATING"},new {accountId=income,credit=125.25m}}};
        await Post("journals",receipt with {entryDate="2026-02-01"},400);
        await Post("journals",receipt with {lines=new object[] {new {accountId=cash,debit=1},new {accountId=income,credit=2}}},400);
        await Post("journals",receipt with {lines=new object[] {new {accountId=cash,debit=1},new {accountId=income,credit=1}}},400);
        await Post("journals",receipt with {lines=new object[] {new {accountId=expense,debit=0.001m},new {accountId=income,credit=0.001m}}},400);
        await Post("journals",receipt with {lines=new object[] {
            new {accountId=cash,debit=5,flowClass="OPERATING"},new {accountId=foreign,credit=5}}},400);
        await Post("journals",receipt with {lines=new object[] {
            new {accountId=cash,debit=5,flowClass="TRANSFER"},new {accountId=income,credit=5}}},400);
        Equal(await Get("journals"),"totalCount",0);
        var rejected = await Post("journals",receipt with {code="REJECT"});
        await Decide(rejected,"REJECT");
        var journal=await Post("journals",receipt);
        string Report(string name) => "reports/"+name+"?periodId="+periodId;
        async Task<JsonElement> Statement(string name) => (await Get(Report(name))).GetProperty("statement");
        Equal(await Get(Report("general-ledger")),"totalCount",0);
        await Decide(open,"REQUEST_CLOSE",409,90);
        await Decide(journal);
        await Approve("journals",receipt with {code="J2",lines=new object[] {
            new {accountId=expense,debit=20.25m,budgetId},new {accountId=cash,credit=20.25m,flowClass="OPERATING"}}});
        if ((await Get("journals/"+Id(journal)+"/lines")).GetArrayLength()!=2) throw new Exception("Journal lines");
        Equal(await Get(Report("general-ledger")),"totalCount",4);
        Equal((await Get("budgets")).GetProperty("items")[0],"utilized",20.25m);
        var trial=await Statement("trial-balance");
        Equal(trial,"debit",145.50m);
        Equal(trial,"credit",145.50m);
        Equal(await Statement("income-expenditure"),"surplus",105);
        var balance = await Statement("balance-sheet");
        Equal(balance,"assets",105);
        Equal(balance,"accumulatedResult",105);
        Equal(await Statement("cash-flow"),"netChange",105);
        var closing = await Decide(open,"REQUEST_CLOSE",200,90);
        await Decide(closing,"CLOSE");
        await Post("journals",receipt with {code="LATE"},409);
        periodId=await Approve("periods",fiscal with {code="P2",startsOn="2026-02-01",endsOn="2026-02-28"});
        Equal(await Statement("cash-flow"),"opening",105);
        Equal(await Statement("income-expenditure"),"surplus",0);
        var bank2 = await Approve("accounts",new {code="BANK2",description="Bank 2",category="ASSET",isCash=true});
        await Approve("journals",receipt with {code="TRANSFER",periodId=periodId,entryDate="2026-02-10",lines=new object[] {
            new {accountId=cash,credit=20,flowClass="TRANSFER"},new {accountId=bank2,debit=20,flowClass="TRANSFER"}}});
        var flow = await Statement("cash-flow");
        Equal(flow,"closing",105);
        Equal(flow,"netChange",0);
        var contra=await Approve("accounts",new {code="CONTRA",description="Contra",category="ASSET"});
        await Get("funds");
        await Get("observations");
        await WorkflowCases.Run(api,db,identity,periodId,cash,bank2,expense,contra,fundId,pdf);
        await Get(Report("general-ledger")+"&accountId="+foreign,404);
        await db.ExecuteAsync("UPDATE colleges SET currency_code='USD' WHERE college_id=118");
        await Post("funds",new {code="BAD",description="Currency changed"},409);
        await db.ExecuteAsync("UPDATE colleges SET currency_code='INR' WHERE college_id=118");
        await Get("reports/trial-balance?periodId=999999",404);
        await api("GET",root+Report("balance-sheet"),403,null,119);
    }
}
