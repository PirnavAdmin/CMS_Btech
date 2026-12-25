using BTech.DTOs.Hod;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class HodRepository(ITenantConnectionFactory connections) : IHodRepository
{
    public async Task<IReadOnlyList<dynamic>> ListReportsAsync(long collegeId, long departmentId)
    {
        await using var c = connections.CreateConnection();
        var rows = await c.QueryAsync("SELECT report_id AS id,title,category,priority,details,status,created_at AS date FROM hod_admin_reports WHERE college_id=@collegeId AND department_id=@departmentId AND deleted_at IS NULL ORDER BY created_at DESC", new { collegeId, departmentId });
        return rows.AsList();
    }

    public async Task<long> CreateReportAsync(long collegeId, long actorId, HodReportCreateDto r)
    {
        await using var c = connections.CreateConnection();
        return await c.ExecuteScalarAsync<long>("INSERT INTO hod_admin_reports(college_id,department_id,title,category,priority,details,status,created_by) VALUES(@collegeId,@departmentId,@title,@category,@priority,@details,'SUBMITTED',@actorId); SELECT LAST_INSERT_ID();", new { collegeId, actorId, departmentId = r.DepartmentId, r.Title, r.Category, r.Priority, r.Details });
    }

    public async Task<IReadOnlyList<dynamic>> ListRequestsAsync(long collegeId, long departmentId)
    {
        await using var c = connections.CreateConnection();
        var rows = await c.QueryAsync("SELECT request_id AS id,faculty_id AS facultyId,topic,details,status,remarks,created_at AS date FROM hod_faculty_requests WHERE college_id=@collegeId AND department_id=@departmentId ORDER BY created_at DESC", new { collegeId, departmentId });
        return rows.AsList();
    }

    public async Task<long> CreateRequestAsync(long collegeId, long actorId, HodFacultyRequestCreateDto r)
    {
        await using var c = connections.CreateConnection();
        return await c.ExecuteScalarAsync<long>("INSERT INTO hod_faculty_requests(college_id,department_id,faculty_id,topic,details,status,created_by) VALUES(@collegeId,@departmentId,@facultyId,@topic,@details,'PENDING',@actorId); SELECT LAST_INSERT_ID();", new { collegeId, actorId, departmentId = r.DepartmentId, r.FacultyId, r.Topic, r.Details });
    }

    public async Task ReviewRequestAsync(long collegeId, long actorId, long requestId, HodReviewDto r)
    {
        await using var c = connections.CreateConnection();
        await c.ExecuteAsync("UPDATE hod_faculty_requests SET status=@rStatus,remarks=@Remarks,reviewed_by=@actorId,reviewed_at=UTC_TIMESTAMP() WHERE request_id=@requestId AND college_id=@collegeId", new { collegeId, actorId, requestId, rStatus = r.Status, r.Remarks });
    }
}
