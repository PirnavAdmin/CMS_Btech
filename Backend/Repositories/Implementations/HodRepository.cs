using BTech.DTOs.Hod;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class HodRepository(ITenantConnectionFactory connections) : IHodRepository
{
    private static ContractException Denied() => new(403,"HOD_SCOPE","Department or academic year access denied.");

    public async Task<IReadOnlyList<HodDepartmentDto>> MyDepartmentsAsync(HodActor actor,CancellationToken ct)
    {
        await using var c=await connections.OpenConnectionAsync(ct);
        var rows=await c.QueryAsync<HodDepartmentDto>(new CommandDefinition("""
            SELECT department_id AS DepartmentId,department_name AS DepartmentName,department_code AS DepartmentCode
            FROM departments
            WHERE college_id=@CollegeId AND hod_user_id=@UserId AND status=1 AND deleted_at IS NULL
            ORDER BY department_name,department_id
            """,new{actor.CollegeId,actor.UserId},cancellationToken:ct));
        return rows.AsList();
    }

    public async Task<IReadOnlyList<long>> BranchesAsync(HodActor actor, long? departmentId, long? facultyId, CancellationToken ct)
    {
        await using var c = await connections.OpenConnectionAsync(ct);
        var rows = await c.QueryAsync<long>(new CommandDefinition($"""
            SELECT COALESCE(b.branch_id,0) FROM departments d
            LEFT JOIN branches b ON b.department_id=d.department_id AND b.deleted_at IS NULL
            WHERE {HodSql.Department} AND (@departmentId IS NULL OR d.department_id=@departmentId)
              AND (@facultyId IS NULL OR EXISTS (SELECT 1 FROM faculty f WHERE f.faculty_id=@facultyId
                AND f.college_id=d.college_id AND f.department_id=d.department_id AND f.deleted_at IS NULL))
            """, new { actor.CollegeId,actor.UserId,departmentId,facultyId }, cancellationToken:ct));
        return rows.Any() ? rows.Where(x=>x>0).ToArray() : throw Denied();
    }

    public async Task ValidateTimetableAssignmentAsync(HodActor actor,long timetableId,long sectionId,long facultyId,CancellationToken ct)
    {
        await using var c=await connections.OpenConnectionAsync(ct);
        var valid=await c.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT COUNT(*) FROM departments d
            JOIN branches b ON b.department_id=d.department_id AND b.deleted_at IS NULL
            JOIN sections s ON s.branch_id=b.branch_id AND s.department_id=d.department_id
              AND s.college_id=d.college_id AND s.deleted_at IS NULL
            JOIN faculty f ON f.department_id=d.department_id AND f.college_id=d.college_id
              AND f.deleted_at IS NULL AND f.status=1
            JOIN timetables t ON t.section_id=s.section_id AND t.timetable_id=@timetableId
            WHERE d.college_id=@CollegeId AND d.hod_user_id=@UserId AND d.status=1 AND d.deleted_at IS NULL
              AND s.section_id=@sectionId AND f.faculty_id=@facultyId
            """,new{actor.CollegeId,actor.UserId,timetableId,sectionId,facultyId},cancellationToken:ct));
        if(valid!=1) throw Denied();
    }

    private static object Args(HodActor actor,HodListQuery q,HodList list) => new {
        actor.UserId,actor.CollegeId,q.DepartmentId,q.AcademicYearId,q.StudentId,
        Search=string.IsNullOrWhiteSpace(q.Search) ? null : q.Search.Trim(),
        StartDate=q.From?.ToDateTime(TimeOnly.MinValue),EndDate=q.To?.ToDateTime(TimeOnly.MinValue),
        Inbox=list==HodList.Inbox,Academic=list==HodList.AcademicReviews,
        SkipRows=(q.PageNumber-1)*q.PageSize,q.PageSize
    };

    private const string Head = "d.hod_user_id=@UserId";
    private static string Guard(HodList list)
    {
        var owner = list switch {
            HodList.AdminReports => "1=1", // College admin role and assignment verified by service and middleware.
            HodList.Inbox => """
                EXISTS (SELECT 1 FROM faculty f WHERE f.college_id=d.college_id AND f.department_id=d.department_id
                    AND f.user_id=@UserId AND f.status=1 AND f.deleted_at IS NULL)
                """,
            _ => Head
        };
        return $"""
            SELECT d.department_id FROM departments d WHERE d.department_id=@DepartmentId
              AND d.college_id=@CollegeId AND d.status=1 AND d.deleted_at IS NULL AND {owner}
              AND {HodSql.Year} FOR SHARE
            """;
    }

    public async Task<IReadOnlyList<dynamic>> ListAsync(HodActor actor,HodList list,HodListQuery q,CancellationToken ct)
    {
        var sql = list switch {
            HodList.Reports or HodList.AdminReports => HodSql.ReportFields,
            HodList.Requests or HodList.Inbox or HodList.AcademicReviews => HodSql.Requests,
            HodList.Snapshot => HodSql.Snapshot,
            HodList.Students => HodSql.Students,
            HodList.FollowUps => HodSql.FollowUps,
            HodList.Attendance => HodSql.Attendance,
            HodList.Exams => HodSql.Exams,
            _ => throw new ArgumentOutOfRangeException(nameof(list))
        };
        var args=Args(actor,q,list);
        await using var c=await connections.OpenConnectionAsync(ct);
        await using var tx=await c.BeginTransactionAsync(ct);
        if (await c.ExecuteScalarAsync<long?>(new CommandDefinition(Guard(list),args,tx,cancellationToken:ct))==null)
            throw Denied();
        var rows=await c.QueryAsync(new CommandDefinition(sql+" LIMIT @SkipRows,@PageSize",args,tx,cancellationToken:ct));
        await tx.CommitAsync(ct);
        return rows.AsList();
    }

    public async Task<HodDashboardDto> DashboardAsync(HodActor actor,HodListQuery q,CancellationToken ct)
    {
        var args=Args(actor,q,HodList.Requests);
        await using var c=await connections.OpenConnectionAsync(ct);
        var row=await c.QuerySingleOrDefaultAsync<HodDashboardDto>(new CommandDefinition($"""
            SELECT d.department_id AS DepartmentId,
              (SELECT COUNT(*) FROM faculty f WHERE f.college_id=@CollegeId AND f.department_id=@DepartmentId
               AND f.status=1 AND f.deleted_at IS NULL) AS FacultyCount,
              (SELECT COUNT(*) FROM hod_admin_reports WHERE college_id=@CollegeId AND department_id=@DepartmentId
               AND (@AcademicYearId IS NULL OR academic_year_id=@AcademicYearId) AND deleted_at IS NULL AND status<>'CLOSED') AS OpenReports,
              SUM(IF(r.status='SUBMITTED',1,0)) AS PendingUpdates,
              SUM(IF(r.status IN ('PENDING','RETURNED'),1,0)) AS OpenRequests
            FROM departments d LEFT JOIN hod_faculty_requests r ON r.college_id=d.college_id AND r.department_id=d.department_id
              AND (@AcademicYearId IS NULL OR r.academic_year_id=@AcademicYearId)
            WHERE d.department_id=@DepartmentId AND {HodSql.Department} AND {HodSql.Year}
            GROUP BY d.department_id
            """,args,cancellationToken:ct));
        return row ?? throw Denied();
    }

    public Task<long> CreateReportAsync(HodActor actor,HodReportCreateDto r,CancellationToken ct)
        => InsertAsync($"""
            INSERT INTO hod_admin_reports(college_id,department_id,academic_year_id,title,category,priority,details,status,created_by)
            SELECT @CollegeId,@DepartmentId,@AcademicYearId,@Title,@Category,@Priority,@Details,'SUBMITTED',@UserId
            FROM departments d WHERE d.department_id=@DepartmentId AND {HodSql.Department} AND {HodSql.Year}
            """,new {actor.UserId,actor.CollegeId,r.DepartmentId,r.AcademicYearId,r.Title,r.Category,r.Priority,r.Details},ct);

    public Task<long> CreateRequestAsync(HodActor actor,HodFacultyRequestCreateDto r,CancellationToken ct)
        => InsertAsync($"""
            INSERT INTO hod_faculty_requests(college_id,department_id,academic_year_id,faculty_id,category,topic,details,status,created_by)
            SELECT @CollegeId,@DepartmentId,@AcademicYearId,@FacultyId,@Category,@Topic,@Details,'PENDING',@UserId
            FROM departments d JOIN faculty f ON f.department_id=d.department_id AND f.college_id=d.college_id
            WHERE d.department_id=@DepartmentId AND {HodSql.Department} AND {HodSql.Year}
              AND f.faculty_id=@FacultyId AND f.user_id<>@UserId AND f.status=1 AND f.deleted_at IS NULL
            """,new {actor.UserId,actor.CollegeId,r.DepartmentId,r.AcademicYearId,r.FacultyId,r.Category,r.Topic,r.Details},ct);

    public Task<long> AdviseAsync(HodActor actor,HodAdvisingInput r,CancellationToken ct)
        => InsertAsync($"""
            INSERT INTO hod_student_followups(college_id,department_id,academic_year_id,student_id,note,due_date,created_by,created_at)
            SELECT @CollegeId,@DepartmentId,@AcademicYearId,@StudentId,@Note,@DueDate,@UserId,UTC_TIMESTAMP(6)
            FROM departments d JOIN branches b ON b.department_id=d.department_id AND b.deleted_at IS NULL
            JOIN students s ON s.branch_id=b.branch_id AND s.course_id=b.course_id AND s.college_id=d.college_id
            WHERE d.department_id=@DepartmentId AND {HodSql.Department} AND {HodSql.Year}
              AND s.student_id=@StudentId AND s.status=1 AND s.deleted_at IS NULL AND s.academic_year_id=@AcademicYearId
            """,new {actor.UserId,actor.CollegeId,r.DepartmentId,r.AcademicYearId,r.StudentId,r.Note,
                DueDate=r.DueDate!.Value.ToDateTime(TimeOnly.MinValue)},ct);

    private async Task<long> InsertAsync(string sql,object args,CancellationToken ct)
    {
        await using var c=await connections.OpenConnectionAsync(ct);
        var id=await c.ExecuteScalarAsync<long?>(new CommandDefinition(sql+"; SELECT LAST_INSERT_ID() WHERE ROW_COUNT()=1;",
            args,cancellationToken:ct));
        return id ?? throw Denied();
    }

    public async Task ChangeAsync(HodActor actor,HodChange change,CancellationToken ct)
    {
        var (table,key,update,allowed)=change.Action switch {
            HodAction.Respond => ("hod_faculty_requests","request_id",
                "r.response_text=@Message,r.responded_by=@UserId,r.responded_at=UTC_TIMESTAMP(6),r.status='SUBMITTED'",
                """
                r.status IN ('PENDING','RETURNED') AND EXISTS (SELECT 1 FROM faculty f
                  WHERE f.faculty_id=r.faculty_id AND f.college_id=r.college_id AND f.department_id=r.department_id
                    AND f.user_id=@UserId AND f.status=1 AND f.deleted_at IS NULL)
                """),
            HodAction.Review => ("hod_faculty_requests","request_id",
                "r.status=@Status,r.remarks=@Message,r.reviewed_by=@UserId,r.reviewed_at=UTC_TIMESTAMP()",
                Head+" AND r.status='SUBMITTED' AND r.responded_by<>@UserId"),
            HodAction.Reply => ("hod_admin_reports","report_id",
                "r.status='CLOSED',r.reply=@Message,r.replied_by=@UserId,r.replied_at=UTC_TIMESTAMP(6)",
                "r.deleted_at IS NULL AND r.status='SUBMITTED' AND r.replied_at IS NULL AND r.created_by<>@UserId"),
            HodAction.Close => ("hod_student_followups","followup_id",
                "r.resolution=@Message,r.closed_by=@UserId,r.closed_at=UTC_TIMESTAMP(6)",Head+" AND r.closed_at IS NULL"),
            _ => throw new ArgumentOutOfRangeException(nameof(change))
        };
        // Identifiers and predicates above are fixed code. Values are always bound parameters.
        var year=HodSql.Year.Replace("@AcademicYearId","r.academic_year_id");
        await using var c=await connections.OpenConnectionAsync(ct);
        var count=await c.ExecuteAsync(new CommandDefinition($"""
            UPDATE {table} r JOIN departments d ON d.department_id=r.department_id AND d.college_id=r.college_id
            SET {update} WHERE r.{key}=@Id AND r.college_id=@CollegeId AND d.status=1 AND d.deleted_at IS NULL
              AND {allowed} AND {year}
            """,new {actor.UserId,actor.CollegeId,change.Id,change.Status,change.Message},cancellationToken:ct));
        if(count!=1) throw new ContractException(409,"HOD_CONFLICT","Record unavailable or already processed.");
    }
}
