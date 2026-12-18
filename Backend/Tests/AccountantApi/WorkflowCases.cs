using Dapper;
using MySqlConnector;
using System.Text.Json;

internal static class WorkflowCases
{
    public static async Task Run(Cases.Request api,MySqlConnection db,Action<long> identity,long period,long cash,long bank,long expense,long contra,long fund)
    {
        await db.ExecuteAsync("""
            INSERT INTO users(user_id,college_id,employee_user_id,full_name,password_hash,status) VALUES(93,118,'E93','Authorizer','disabled',1);
            INSERT INTO user_roles(user_id,role_id,status) VALUES(93,8,1);
            INSERT INTO employee_profiles(employee_profile_id,user_id,status) VALUES(3,93,1);
            INSERT INTO staff_access_profiles(employee_profile_id,role_id,designation_id,status) VALUES(3,8,1,1);
            INSERT INTO acct_access VALUES(118,93,0,1);
            INSERT INTO expense_requests(expense_request_id,college_id,request_code,category,description,amount,created_by)
            VALUES(8,118,'EX8','Test','Test',20,90);
            """);
        const string path="fee-accounting/workflows", files="fee-accounting/files";
        await api("GET",path,403,null,119);
        int serial=0;
        long journal=0;
        async Task<long> Add(string kind,long parent=0,long link=0,decimal amount=10,int expected=200)
        {
            var entry=new {kind,code="W"+(++serial),description="test",date="2026-02-15",end="2026-03-31",period,
                debit=expense,credit=kind=="Depreciation"?contra:cash,amount,parent,link,life=2,rate=5,
                reference="STRAIGHT_LINE",category=kind=="Statement"?"IN":"OPERATING"};
            var draft=await api("POST",path,expected,new {entry});
            if(expected!=200)return 0;
            var id=draft.GetProperty("id").GetInt64();
            if(kind=="Asset")
            {
                var bytes=System.Text.Encoding.ASCII.GetBytes("%PDF-1.4\n%%EOF");
                var upload=await api("POST",files,200,new {workflowId=id,filename="proof.pdf",content=bytes});
                var url=files+"/"+upload.GetProperty("id");
                await api("GET",url,403,null,119);
                if(!(await api("GET",url,200)).GetProperty("content").GetBytesFromBase64().SequenceEqual(bytes)) throw new Exception("Download mismatch");
            }
            await api("PUT",path,200,new {id,revision=1,action="SAVE",entry});
            await api("PUT",path,409,new {id,revision=1,action="SUBMIT"});
            await api("PUT",path,200,new {id,revision=2,action="SUBMIT"});
            var review=new {id,revision=3,action="REVIEW"};
            await api("PUT",path,403,review);
            identity(92);
            if(kind=="Payment") {await api("PUT",path,403,review);identity(93);}
            await api("PUT",path,200,review);
            var approved=await api("PUT",path,200,new {id,revision=4,action="APPROVE"});
            if(kind=="Deposit")journal=approved.GetProperty("journal").GetInt64();
            identity(90);
            return id;
        }
        var asset=await Add("Asset");
        await Add("Depreciation",asset);
        await Add("Depreciation",asset,expected:409);
        await Add("Disposal",asset);
        var tax=await Add("Tax");
        await Add("Deadline",tax);
        await Add("Transaction",tax);
        var account=await Add("Bank",link:bank);
        var deposit=await Add("Deposit",account);
        await Add("Reverse",deposit);
        await Add("Deposit",account);
        var statement=await Add("Statement",account);
        var match=await Add("Match",statement,journal);
        await Add("Match",statement,journal,expected:409);
        await Add("Unmatch",match);
        await Add("Match",statement,journal);
        var claim=await Add("Expense",link:8,amount:15);
        await db.ExecuteAsync("""
            INSERT INTO staff_finance_requests(request_id,college_id,employee_profile_id,request_type,request_code,category,description,amount,created_by)
            VALUES(8,118,1,'CLAIM','CL8','Test','Test',20,90)
            """);
        var reimbursement=await Add("Claim",link:8);
        await Add("Payment",reimbursement);
        var payment=await Add("Payment",claim);
        await Add("Payment",claim,expected:409);
        var grant=await Add("Grant",link:fund);
        await Add("Release",grant);
        await Add("Utilization",grant,payment);
        var register=await api("GET",path,200);
        if(register.GetProperty("items").GetArrayLength()!=21 ||
            await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflows w JOIN acct_records r ON w.journal_id=r.id WHERE r.state='POSTED'")!=6)
            throw new Exception("Workflow persistence");
    }
}
