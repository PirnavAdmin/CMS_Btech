using Dapper;
using MySqlConnector;
using System.Text.Json;

internal static class WorkflowCases
{
    public static async Task Run(Cases.Request api,MySqlConnection db,Action<long> identity,long period,long cash,long bank,long expense,long contra,long fund,string pdf)
    {
        await db.ExecuteAsync("""
            INSERT INTO users(user_id,college_id,employee_user_id,full_name,password_hash,status) VALUES(93,118,'E93','Authorizer','disabled',1);
            INSERT INTO user_roles(user_id,role_id,status) VALUES(93,8,1);
            INSERT INTO employee_profiles(employee_profile_id,user_id,status) VALUES(3,93,1);
            INSERT INTO staff_access_profiles(employee_profile_id,role_id,designation_id,status) VALUES(3,8,1,1);
            INSERT INTO acct_access VALUES(118,93,0,1);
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
                await api("POST",files,400,new {workflowId=id,filename="proof.pdf",content="string"});
                await api("POST",files,400,new {workflowId=id,filename="proof.pdf",content="data:application/pdf;base64,"+pdf});
                identity(92);
                await api("POST",files,403,new {workflowId=id,filename="proof.pdf",content=pdf});
                identity(90);
                await api("POST",files,400,new {workflowId=id,filename="proof.PDF",content=pdf});
                await api("POST",files,400,new {workflowId=id,filename="proof.pdf",content=Convert.ToBase64String(new byte[12])});
                await api("GET",files+"/999999",404);
                var upload=await api("POST",files,200,new {workflowId=id,filename="proof.pdf",content=pdf});
                var url=files+"/"+upload.GetProperty("id");
                await api("GET",url,403,null,119);
                var download=await api("GET",url,200);
                if(download.GetProperty("workflowId").GetInt64()!=id || download.GetProperty("filename").GetString()!="proof.pdf" ||
                   !download.GetProperty("content").GetBytesFromBase64().SequenceEqual(Convert.FromBase64String(pdf)))
                    throw new Exception("Download mismatch");
                var secondPdf=Convert.ToBase64String(Convert.FromBase64String(pdf).Append((byte)10).ToArray());
                var another=await api("POST",files,200,new {workflowId=id,filename="second.pdf",content=secondPdf});
                var otherId=another.GetProperty("id").GetInt64();
                var other=await api("GET",files+"/"+otherId,200);
                if(otherId==id || other.GetProperty("workflowId").GetInt64()!=id ||
                   other.GetProperty("filename").GetString()!="second.pdf" || other.GetProperty("content").GetString()!=secondPdf)
                    throw new Exception("File and workflow identifiers confused");
                Console.WriteLine($"Verified PDF round trip for draft {id}, {url}");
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
            if(kind=="Asset")
                await api("POST",files,403,new {workflowId=id,filename="late.pdf",content=pdf});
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
        var expenseRequest=await api("POST","fee-finance/expense-requests",201,
            new {category="Office",description="Supplies",amount=20});
        var staffRequest=await api("POST","fee-finance/staff-requests",201,
            new {requestType="CLAIM",category="Travel",description="Travel",amount=20});
        var rejectionEntry=new {kind="Expense",code="DECLINE",description="Review requested",date="2026-02-15",
            amount=15,link=expenseRequest.GetProperty("expenseRequestId").GetInt64()};
        var rejectedId=(await api("POST",path,200,new {entry=rejectionEntry})).GetProperty("id").GetInt64();
        await api("PUT",path,200,new {id=rejectedId,revision=1,action="SUBMIT"});
        identity(92);
        await api("PUT",path,200,new {id=rejectedId,revision=2,action="REJECT"});
        identity(90);
        if(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflows WHERE id=@rejectedId AND state='REJECTED' AND journal_id IS NULL",new {rejectedId})!=1)
            throw new Exception("Rejected expense incorrectly posted");
        var claim=await Add("Expense",link:expenseRequest.GetProperty("expenseRequestId").GetInt64(),amount:15);
        var reimbursement=await Add("Claim",link:staffRequest.GetProperty("requestId").GetInt64());
        await Add("Payment",reimbursement);
        var payment=await Add("Payment",claim);
        await Add("Payment",claim,expected:409);
        var posted=await db.QuerySingleAsync<decimal>("""
            SELECT SUM(l.debit) FROM acct_workflows w
            JOIN acct_lines l ON l.journal_id=w.journal_id AND l.college_id=w.college_id
            WHERE w.id=@payment AND w.approver=93 AND w.state='APPROVED'
            HAVING SUM(l.credit)=SUM(l.debit)
            """,new {payment});
        var authorized=await db.ExecuteScalarAsync<decimal>("SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.Amount')) FROM acct_workflows WHERE id=@claim",new {claim});
        if(posted!=10 || authorized-posted!=5) throw new Exception("Partial payment posting");
        var grant=await Add("Grant",link:fund);
        await Add("Release",grant);
        await Add("Utilization",grant,payment);
        var register=await api("GET",path,200);
        if(register.GetProperty("items").GetArrayLength()!=22 ||
            await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflows WHERE state='APPROVED' AND revision=5 AND creator=90 AND reviewer=approver AND approver=IF(kind='Payment',93,92)")!=21 ||
            await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflow_events WHERE action_name IN ('SAVE','SUBMIT','REVIEW','APPROVE','REJECT')")!=108 ||
            await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflow_files WHERE uploaded_by=90 AND sha256=UPPER(SHA2(content,256))")!=2 ||
            await db.ExecuteScalarAsync<int>("""
                SELECT COUNT(*) FROM (
                    SELECT w.id FROM acct_workflows w JOIN acct_lines l ON l.college_id=w.college_id AND l.journal_id=w.journal_id
                    GROUP BY w.id HAVING SUM(l.debit)=SUM(l.credit) AND SUM(l.debit)>0
                ) balanced
                """)!=6 ||
            await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM acct_workflows w JOIN acct_records r ON w.journal_id=r.id WHERE r.state='POSTED'")!=6)
            throw new Exception("Workflow persistence");
    }
}
