using System.Text.Json;
using Dapper;
using MySqlConnector;

internal static class Cases
{
    internal delegate Task<JsonElement> Request(string method,string path,int status,object? body=null,int college=118);
    internal static async Task Run(Request api,MySqlConnection db)
    {
        const string payment="fee-collection/payments", fines="fee-collection/fines", payroll="faculty-payroll/",
            salary=payroll+"salary-records";
        var pay=new {studentFeeId=1,feeAmount=100m,paymentMode="UPI",transactionReference="API-001"};
        var fine=new {studentFeeId=1,amount=10,reason="Late fee"};
        var reports=new[]{"fee-finance/request-audit","fee-finance/document-references","faculty-payroll/audit"};
        var draft=new {collegeId=118,facultyId=5,payrollMonth="2026-01",payDate="2026-01-31",grossSalary=5000,deductions=100};
        foreach(var title in new[]{"HR","Receptionist","Lab Assistant"})
        {
            await db.ExecuteAsync("UPDATE designations SET title=@title",new {title});
            foreach(var report in reports) await api("GET",report,403);
            await api("POST",payment,403,pay);
            await api("POST",fines,403,fine);
            await api("POST",fines+"/1/waive",403,new {waivedAmount=10,reason="Review"});
            await api("POST",salary,403,draft);
            await api("POST",payroll+"1/process",403,new {revisionNo=1});
            await api("PUT",payroll+"1/hold",403,new {revisionNo=1,reason="Review"});
            await api("PUT",payroll+"1/release-hold",403,new {revisionNo=1});
            await api("POST",payroll+"1/confirm-payment",403,new {revisionNo=1,paymentReference="DENIED"});
        }
        await db.ExecuteAsync("UPDATE designations SET title='Accountant'");
        await db.ExecuteAsync("INSERT INTO user_module_permissions(user_id,college_id,module_key,can_view,can_create,updated_by) VALUES(90,118,'fees',1,0,90)");
        await api("POST",payment,403,pay);
        await api("POST",fines,403,fine);
        await api("POST","fee-refunds",403,new {paymentId=1,requestedAmount=1,reason="Test"});
        await db.ExecuteAsync("DELETE FROM user_module_permissions WHERE user_id=90 AND college_id=118 AND module_key='fees'");
        await api("POST",payment,403,pay,119);
        await api("POST",fines,403,fine,119);
        await api("POST",salary,403,draft with {collegeId=119});
        await api("POST",payment,400,pay with {studentFeeId=2});
        await api("POST",fines,400,fine with {studentFeeId=2});
        await api("POST",salary,400,draft with {facultyId=6});
        await api("POST",payment,400,pay with {feeAmount=1.123m});
        await api("POST",payment,400,pay with {transactionReference=""});
        await api("POST",payment,400,pay with {feeAmount=501});
        var before=await api("GET","fee-collection/dashboard",200);
        if(before.GetProperty("totalAssigned").GetDecimal()!=500 || before.GetProperty("totalPending").GetDecimal()!=500 ||
           before.GetProperty("collectionTrend").GetArrayLength()!=0) throw new Exception(before.ToString());
        var paid=await api("POST",payment,201,pay);
        await api("POST",payment,409,pay);
        if(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM fee_payments")!=1 ||
           await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM fee_receipts")!=1)
            throw new Exception("Duplicate reference left a partial posting");
        var pid=paid.GetProperty("paymentId").GetInt64();
        var rid=paid.GetProperty("receiptId").GetInt64();
        foreach(var route in new[]{payment+$"/{pid}/receipt",$"fee-collection/receipts/{rid}"})
        {
            var receipt=await api("GET",route,200);
            if(receipt.GetProperty("receiptId").GetInt64()!=rid || receipt.GetProperty("paymentId").GetInt64()!=pid ||
               receipt.GetProperty("totalAmount").GetDecimal()!=100 || string.IsNullOrWhiteSpace(receipt.GetProperty("receiptNumber").GetString()))
                throw new Exception(receipt.ToString());
        }
        await api("POST",payment,409,pay);
        var history=await api("GET","fee-collection/history?paymentMode=UPI",200);
        var transfers=await api("GET","fee-collection/history?paymentMode=BANK_TRANSFER",200);
        if(history.GetProperty("items")[0].GetProperty("transactionReference").GetString()!=pay.transactionReference ||
           transfers.GetProperty("totalCount").GetInt32()!=0)
            throw new Exception("Incorrect payment reference filter");
        await api("GET",$"fee-collection/receipts/{rid}",403,null,119);
        await api("POST",fines,400,fine with {amount=0});
        var dashboard = await api("GET","fee-collection/dashboard",200);
        var category=dashboard.GetProperty("byCategory").EnumerateArray().Single();
        var day=dashboard.GetProperty("collectionTrend").EnumerateArray().Single();
        if(dashboard.GetProperty("totalCollected").GetDecimal()!=100 || dashboard.GetProperty("totalPending").GetDecimal()!=400 ||
           category.GetProperty("feeCategoryId").GetInt64()!=1 || category.GetProperty("assigned").GetDecimal()!=500 ||
           category.GetProperty("collected").GetDecimal()!=100 || category.GetProperty("pending").GetDecimal()!=400 ||
           day.GetProperty("amount").GetDecimal()!=100 || day.GetProperty("paymentCount").GetInt32()!=1 ||
           day.GetProperty("date").GetDateTime().Date!=history.GetProperty("items")[0].GetProperty("paymentDate").GetDateTime().Date)
            throw new Exception(dashboard.ToString());
        const string ledger="fee-students/1/ledger";
        var rowBeforeRefund=(await api("GET",ledger,200)).EnumerateArray().Single();
        if(rowBeforeRefund.GetProperty("paidAmount").GetDecimal()!=100 || rowBeforeRefund.GetProperty("balance").GetDecimal()!=400)
            throw new Exception(rowBeforeRefund.ToString());
        await api("GET",ledger,403,null,119);
        await api("GET","fee-students/2/ledger",404);
        // Switch within the same college after a payment, then return to the payer.
        foreach (var id in new[] { 3, 1 })
        {
            var rows=await api("GET",$"fee-students/{id}/ledger",200);
            var count=id==1 ? 1 : 0;
            if(rows.GetArrayLength()!=count || (count==1 &&
                (rows[0].GetProperty("studentId").GetInt64()!=id ||
                 rows[0].GetProperty("paidAmount").GetDecimal()!=100 ||
                 rows[0].GetProperty("balance").GetDecimal()!=400)))
                throw new Exception($"Unexpected ledger for student {id}: {rows}");
            foreach(var resource in new[]{"pending","history"})
            {
                var page=await api("GET",$"fee-collection/{resource}?studentId={id}&pageSize=100",200);
                var items=page.GetProperty("items");
                if(page.GetProperty("totalCount").GetInt32()!=count || items.GetArrayLength()!=count ||
                    items.EnumerateArray().Any(item=>item.GetProperty("studentId").GetInt64()!=id))
                    throw new Exception($"Unexpected {resource} for student {id}: {page}");
            }
        }
        const string refunds="fee-refunds";
        var limit=$"{refunds}/payments/{pid}/request-limit";
        await api("GET",limit,403,null,119);
        await api("GET",refunds+"/payments/9999/request-limit",404);
        // Reserve only after the real fixture payment and its receipt exist.
        await api("POST",refunds,201,new {paymentId=pid,requestedAmount=10m,reason="First reservation"});
        if((await api("GET",limit,200)).GetProperty("remainingRequestAmount").GetDecimal()!=90) throw new Exception("Initial limit");
        var request=new {paymentId=pid,requestedAmount=30m,reason="Duplicate payment reported"};
        await api("POST",refunds,403,request,119);
        var created=await api("POST",refunds,201,request);
        var refundDetail=await api("GET",refunds+"/"+created.GetProperty("refundRequestId"),200);
        if(refundDetail.GetProperty("history")[0].GetProperty("action").GetString()!="REQUEST_CREATED" ||
           (await api("GET",limit,200)).GetProperty("remainingRequestAmount").GetDecimal()!=60 ||
           (await api("GET",refunds+"?paymentId="+pid,200)).GetProperty("totalCount").GetInt32()!=2)
            throw new Exception(refundDetail.ToString());
        await api("POST",refunds,400,request with {requestedAmount=60.01m});
        if((await api("GET",ledger,200))[0].GetProperty("balance").GetDecimal()!=400 ||
           (await api("GET","fee-collection/dashboard",200)).GetProperty("totalCollected").GetDecimal()!=100 ||
           (await api("GET",$"fee-collection/receipts/{rid}",200)).GetProperty("totalAmount").GetDecimal()!=100)
            throw new Exception("Refund request changed financial balances");
        var pending = await api("GET","fee-collection/pending",200);
        if(pending.GetProperty("totalCount").GetInt32()!=1 ||
           pending.GetProperty("items")[0].GetProperty("balanceAmount").GetDecimal()!=400)
            throw new Exception(pending.ToString());
        await api("GET","fee-collection/dashboard",403,null,119);
        var fid=(await api("POST",fines,201,fine)).GetProperty("fineId").GetInt64();
        var assessed = await api("GET",fines+"?pendingOnly=true",200);
        if(assessed.GetProperty("items")[0].GetProperty("fineId").GetInt64()!=fid)
            throw new Exception(assessed.ToString());
        var waive=fines+$"/{fid}/waive";
        await api("POST",waive,400,new {waivedAmount=11,reason="Review"});
        var waiver=new {waivedAmount=10,reason="Review"};
        var waived=await api("POST",waive,200,waiver);
        if(waived.GetProperty("waivedAmount").GetDecimal()!=10) throw new Exception(waived.ToString());
        await api("POST",waive,400,waiver);

        await api("POST",salary,400,draft with {deductions=6000});
        var row=await api("POST",salary,201,draft);
        var routeBase=payroll+row.GetProperty("payrollId").GetInt64()+"/";
        static void Check(JsonElement row,string state,int rev)
        {
            if(row.GetProperty("status").GetString()!=state || row.GetProperty("revisionNo").GetInt32()!=rev)
                throw new Exception(row.ToString());
        }
        Check(row,"Draft",1);
        // Faculty 5 belongs to another employee in the same college.
        var detail = routeBase.TrimEnd('/');
        await db.ExecuteAsync("UPDATE faculty SET user_id=90 WHERE faculty_id=5");
        await api("GET",payroll+"my-payslips/"+row.GetProperty("payrollId").GetInt64(),404);
        await db.ExecuteAsync("UPDATE faculty SET user_id=92 WHERE faculty_id=5");
        await api("GET",detail,200);
        await api("GET",detail,403,null,119);
        await db.ExecuteAsync("UPDATE designations SET title='Receptionist'");
        await api("GET",detail,404);
        await api("POST",routeBase+"process",403,new {revisionNo=1});
        await db.ExecuteAsync("UPDATE designations SET title='Accountant'");
        await api("POST",salary,409,draft);
        Check(await api("POST",routeBase+"process",200,new {revisionNo=1}),"Processed",2);
        await api("POST",routeBase+"process",409,new {revisionNo=1});
        await api("PUT",routeBase+"hold",400,new {reason="Missing revision"});
        Check(await api("PUT",routeBase+"hold",200,new {revisionNo=2,reason="Review"}),"Hold",3);
        var confirm=routeBase+"confirm-payment";
        var reference=new {revisionNo=4,paymentReference="TEST-01"};
        await api("POST",confirm,409,reference with {revisionNo=3});
        Check(await api("PUT",routeBase+"release-hold",200,new {revisionNo=3}),"Processed",4);
        await api("POST",confirm,400,reference with {paymentReference=""});
        Check(await api("POST",confirm,200,reference),"Paid",5);
        Check(await api("POST",confirm,200,reference),"Paid",5);
        await api("POST",confirm,409,reference with {paymentReference="SECOND"});
        var slips = payroll+"payslips?month=2026-01";
        var personal = await api("GET",slips,200);
        var register = await api("GET",slips+"&management=true",200);
        if (personal.GetArrayLength()!=0 || register.GetArrayLength()!=1)
            throw new Exception($"Unexpected payslips. Personal {personal}, register {register}, paid {row}");
        var mine = payroll+"my-payslips/"+row.GetProperty("payrollId").GetInt64();
        await api("GET",mine,404);
        await api("GET",mine,403,null,119);
        await api("GET",payroll+"my-payslips/0",404);
        await api("GET",payroll+"my-summary?year=0",400);
        var summary = await api("GET",payroll+"my-summary?year=2026",200);
        if(summary.GetProperty("payslips").GetArrayLength()!=0) throw new Exception(summary.ToString());
        await db.ExecuteAsync("UPDATE faculty SET user_id=90 WHERE faculty_id=5");
        Check(await api("GET",mine,200),"Paid",5);
        summary = await api("GET",payroll+"my-summary?year=2026",200);
        Check(summary.GetProperty("payslips")[0],"Paid",5);
        if(summary.GetProperty("nextExpectedSalaryDate").ValueKind!=JsonValueKind.Null)
            throw new Exception("Unexpected unscheduled payday");
        await db.ExecuteAsync("UPDATE faculty SET user_id=92 WHERE faculty_id=5");
        await CheckFinanceDocuments(api, reports[1]);
        await api("GET","fee-assignments/concessions?page=1&pageSize=25",200);
        await api("GET","academic-fee-plans?collegeId=118&page=1&pageSize=100",200);
        var approvedPlan=await api("POST","academic-fee-plans/1/approve?collegeId=118",200,new {expectedRevision=2});
        if(approvedPlan.GetProperty("status").GetString()!="APPROVED" ||
           await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM academic_fee_plan_audit WHERE fee_structure_id=1 AND actor_id=90")!=1)
            throw new Exception("Plan approval missing");
        await api("POST","academic-fee-plans/1/approve?collegeId=118",409,new {expectedRevision=2});
        var employees=await api("GET",payroll+"employees",200);
        if(employees.GetArrayLength()!=1 || employees[0].GetProperty("facultyId").GetInt64()!=5 ||
           employees[0].GetProperty("employeeId").GetString()!="F5" ||
           employees[0].GetProperty("fullName").GetString()!="Test" ||
           employees[0].GetProperty("department").GetString()!="Accounts" ||
           employees[0].GetProperty("employmentStatus").GetString()!="Active")
            throw new Exception("Payroll employee directory fields or college scope are incomplete: "+employees);
        await api("GET","faculty-payroll?month=2026-01",200);
        await api("GET",salary+"?month=2026-01",200);
        await api("GET",payroll+"export?month=2026-01",200);
        const string plans="fee-collection/installment-plans?academicYearId=1", banks="faculty-payroll/staff-bank-details";
        await api("GET",plans,403,null,119);
        await api("GET",banks,403,null,119);
        await api("GET","fee-collection/installment-plans",400);
        await api("GET",banks+"?limit=201",400);
        await db.ExecuteAsync("""
            INSERT INTO payroll_salary_assignments(college_id,faculty_id,bank_account_no)
            VALUES(118,5,'123456789'),(119,6,'987654321');
            INSERT INTO student_fees(fee_code,fee_assignment_id,installment_number,amount,due_date,status)
            VALUES('TEST-INST',1,2,50,CURDATE()+INTERVAL 1 MONTH,'ACTIVE');
            """);
        var bankRows=await api("GET",banks,200);
        if(bankRows.GetArrayLength()!=1 || bankRows[0].GetProperty("maskedAccountNumber").GetString()!="****6789"
            || bankRows.ToString().Contains("123456789")) throw new Exception("Bank masking or scope failed");
        var planRows=await api("GET",plans,200);
        if(planRows.GetArrayLength()!=1 || planRows[0].GetProperty("installments").GetInt32()!=2)
            throw new Exception("Installment grouping failed");
        if((await api("GET",plans+"&afterId=1",200)).GetArrayLength()!=0 ||
           (await api("GET",banks+"?afterId=5",200)).GetArrayLength()!=0)
            throw new Exception("Screen cursor failed");
        foreach(var (report,total) in reports.Zip(new[]{6,2,5}))
        {
            await api("GET",report,403,null,119);
            await api("GET",report+"?pageSize=101",400);
            var data=await api("GET",report,200);
            if(data.GetProperty("totalCount").GetInt32()!=total || data.GetProperty("items").GetArrayLength()!=total ||
               data.ToString().Contains("FOREIGN") || data.ToString().Contains("TEST-01"))
                throw new Exception(data.ToString());
            if(report==reports[0] && !data.GetProperty("items").EnumerateArray().Any(x=>
                x.GetProperty("recordCode").GetString()==created.GetProperty("refundRequestCode").GetString() &&
                x.GetProperty("eventType").GetString()=="REQUEST_CREATED"))
                throw new Exception("Refund audit event missing");
            var page=await api("GET",report+"?page=2&pageSize=1",200);
            if(page.GetProperty("items")[0].ToString()!=data.GetProperty("items")[1].ToString())
                throw new Exception("Inconsistent report pagination");
        }
        await db.ExecuteAsync("INSERT INTO user_module_permissions(user_id,college_id,module_key,can_view,updated_by) VALUES(90,118,'faculty_payroll',0,90)");
        await api("GET",reports[2],403);
        await api("GET",banks,403);
        await api("GET",reports[0],200);
        if(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM faculty_payroll_audit WHERE actor_user_id=90")!=5 ||
           await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM fee_payments p JOIN fee_receipts r ON p.payment_id=r.payment_id WHERE p.created_by=90 AND r.issued_by=90")!=1)
            throw new Exception("Incorrect financial audit actor");
        foreach(var (table,count) in new[]{("fee_payments",1),("fee_receipts",1),("fee_fines",1),("faculty_payroll",1),("faculty_payroll_audit",5)})
            if(await db.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}")!=count)
                throw new Exception($"Unexpected number of rows in {table}");
        await api("POST","fee-finance/staff-requests",201,new {requestType="ADVANCE",category="Travel",description="Conference",amount=20});
        await db.ExecuteAsync("DELETE FROM user_module_permissions WHERE user_id=90 AND module_key='faculty_payroll'");
        var next=draft with {payrollMonth="2026-02",payDate="2026-02-28"};
        var second=await api("POST",salary,201,next);
        var edit=payroll+second.GetProperty("payrollId")+"/salary";
        var update=new {next.collegeId,next.facultyId,next.payrollMonth,next.payDate,grossSalary=5100,next.deductions,revisionNo=1};
        Check(await api("PUT",edit,200,update),"Draft",2);
        await api("PUT",edit,409,update);
        if((await api("GET",payroll+second.GetProperty("payrollId"),200)).GetProperty("netSalary").GetDecimal()!=5000)
            throw new Exception("Salary edit did not persist");
    }

    private static async Task CheckFinanceDocuments(Request api, string documents)
    {
        // A foreign document exists. It must not affect this college's count or page.
        var empty = await api("GET", documents+"?page=1&pageSize=25", 200);
        if (empty.GetProperty("totalCount").GetInt64() != 0 || empty.GetProperty("totalPages").GetInt32() != 0 ||
            empty.GetProperty("items").GetArrayLength() != 0 || empty.GetProperty("page").GetInt32() != 1 ||
            empty.GetProperty("pageSize").GetInt32() != 25)
            throw new Exception(empty.ToString());

        const string expenses = "fee-finance/expense-requests", staff = "fee-finance/staff-requests";
        var expense = new { category="Office", description="Supplies", amount=10m,
            supportingDocuments=new[] { new { label="Invoice", documentType="Bill", referenceCode="INV-1" } } };
        var claim = new { requestType="CLAIM", category="Travel", description="Travel", amount=10m,
            supportingDocuments=new[] { new { label="Ticket" } } };
        await api("POST", expenses, 403, expense, 119);
        await api("POST", staff, 403, claim, 119);
        var created = await api("POST", expenses, 201, expense);
        var detail = await api("GET", expenses+"/"+created.GetProperty("expenseRequestId").GetInt64(), 200);
        if (detail.GetProperty("supportingDocuments").GetArrayLength() != 1 ||
            detail.GetProperty("history").GetArrayLength() != 1 ||
            detail.GetProperty("requestCode").GetString() != created.GetProperty("requestCode").GetString())
            throw new Exception(detail.ToString());
        var submitted = await api("POST", staff, 201, claim);
        foreach(var (root,id) in new[]{(expenses,created.GetProperty("expenseRequestId")),(staff,submitted.GetProperty("requestId"))})
        {
            await api("GET",root+"?page=1&pageSize=25",200);
            await api("GET",root+"/"+id,200);
            await api("GET",root+"/"+id+"/history",200);
        }
        const string vendors="fee-finance/vendors";
        var vendor=new {vendorCode="V01",vendorName="Campus Paper",status="ACTIVE"};
        var vendorId=(await api("POST",vendors,201,vendor)).GetProperty("vendorId").GetInt64();
        await api("GET",vendors+"?status=ACTIVE",200);
        var updated=vendor with {vendorName="Campus Paper Ltd"};
        await api("PUT",vendors+"/"+vendorId,200,updated);
        if((await api("GET",vendors+"/"+vendorId,200)).GetProperty("vendorName").GetString()!=updated.vendorName)
            throw new Exception("Vendor edit lost");
        var page = await api("GET", documents, 200);
        var rows = page.GetProperty("items").EnumerateArray().ToDictionary(x => x.GetProperty("source").GetString()!);
        foreach (var (source, request, label) in new[] { ("Expense", created, "Invoice"), ("CLAIM", submitted, "Ticket") })
        {
            var row = rows[source];
            if (row.GetProperty("recordCode").GetString() != request.GetProperty("requestCode").GetString() ||
                row.GetProperty("label").GetString() != label || row.GetProperty("actorId").GetInt64() != 90 ||
                row.GetProperty("eventId").GetInt64() <= 0)
                throw new Exception(row.ToString());
        }
        if (rows["Expense"].GetProperty("documentType").GetString() != "Bill" ||
            rows["Expense"].GetProperty("referenceCode").GetString() != "INV-1")
            throw new Exception(page.ToString());
    }
}
