using Dapper;
using MySqlConnector;

internal sealed class AttendanceClock : TimeProvider
{
    public DateTimeOffset Now { get; set; } = new(2025,12,31,19,0,0,TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => Now;
}

internal static class AttendanceCases
{
    public static async Task Run(Cases.Request api,MySqlConnection db,AttendanceClock clock)
    {
        const string self="faculty-attendance/self", checkIn=self+"/check-in", checkOut=self+"/check-out";
        const string balances="faculty-leave/balances?self=true", requests="faculty-leave/requests?self=true";
        await api("GET",self,409);
        await api("GET",self,403,null,119);
        await db.ExecuteAsync("UPDATE faculty SET user_id=90,employee_profile_id=1,date_of_joining='2025-12-01' WHERE faculty_id=5");
        var initial=await api("GET",self,200);
        if(initial.GetProperty("today").GetDateTime()!=new DateTime(2026,1,1) ||
            initial.GetProperty("records").GetArrayLength()!=0 || !initial.GetProperty("canPunchToday").GetBoolean())
            throw new Exception(initial.ToString());
        await api("PUT",checkOut,409);
        await api("POST",checkIn,200);
        clock.Now=clock.Now.AddHours(8);
        await api("POST",checkIn,200);
        await api("PUT",checkOut,200);
        await db.ExecuteAsync("UPDATE colleges SET timezone='Asia/Kolkata' WHERE college_id=118");
        clock.Now=clock.Now.AddMonths(1);
        var history=await api("GET",self+"?month=2026-01-01",200);
        var rows=history.GetProperty("records");
        if(rows.GetArrayLength()!=1 || rows[0].GetProperty("checkIn").GetDateTime()!=new DateTime(2026,1,1,0,30,0) ||
            rows[0].GetProperty("checkOut").GetDateTime()!=new DateTime(2026,1,1,8,30,0) ||
            history.GetProperty("canPunchToday").GetBoolean()) throw new Exception(history.ToString());
        await api("POST",checkIn,409);
        await db.ExecuteAsync("UPDATE colleges SET timezone='America/New_York' WHERE college_id=118");
        var local=await api("GET",self,200);
        if(local.GetProperty("today").GetDateTime()!=new DateTime(2026,1,31)) throw new Exception(local.ToString());
        await db.ExecuteAsync("UPDATE colleges SET timezone='Asia/Kolkata' WHERE college_id=118");
        var request=new {facultyId=5,policyId="P1",leaveTypeId="AL",fromDate="2026-02-02",toDate="2026-02-02",reason="Personal"};
        await api("GET","faculty-leave/types?status=Active",200);
        if((await api("GET",balances,200)).GetArrayLength()!=0) throw new Exception("Inactive policy exposed");
        await api("POST",requests,400,request);
        await db.ExecuteAsync("UPDATE faculty_leave_policies SET status='Active' WHERE policy_id='P1'");
        var available=await api("GET",balances,200);
        if(available.GetArrayLength()!=1 || available[0].GetProperty("entitlement").GetDecimal()!=10)
            throw new Exception(available.ToString());
        await api("POST",requests,400,request with {toDate="2026-02-01"});
        var created=await api("POST",requests,201,request);
        var pending=await api("GET",requests,200);
        if(pending.GetArrayLength()!=1 || pending[0].GetProperty("applied").GetDateTime()!=new DateTime(2026,2,1) ||
            (await api("GET",balances,200))[0].GetProperty("pending").GetDecimal()!=1)
            throw new Exception(pending.ToString());
        var cancel=new {leaveRequestId=created.GetProperty("id").GetInt64()};
        await api("PUT","faculty-leave/self/cancel",200,cancel);
        await api("PUT","faculty-leave/self/cancel",409,cancel);
        if((await api("GET",balances,200))[0].GetProperty("pending").GetDecimal()!=0)
            throw new Exception("Pending days remained after cancellation");
    }
}
