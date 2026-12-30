using System.Data;
using System.Text.Json;
using BTech.DTOs.Electives;
using BTech.MultiTenancy;
using BTech.Repositories.Interfaces;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations;

public sealed partial class ElectiveProposalRepository(ITenantConnectionFactory connections) : IElectiveProposalRepository
{
    private sealed class Proposal
    {
        public long Id { get; init; }
        public long DepartmentId { get; init; }
        public long AcademicYearId { get; init; }
        public long BranchId { get; init; }
        public long SemesterId { get; init; }
        public string Title { get; init; }="";
        public string Stage { get; init; }="";
        public int Revision { get; init; }
        public DateTime OpensAt { get; init; }
        public DateTime ClosesAt { get; init; }
        public long? PublishedGroupId { get; init; }
        public string? DepartmentName { get; init; }
        public string? CourseName { get; init; }
        public string? BranchName { get; init; }
        public string? SemesterName { get; init; }
        public string? AcademicYearName { get; init; }
    }

    private static ContractException Invalid(string text)=>new(400,"ELECTIVE_INPUT",text);
    private static ContractException Conflict(string text)=>new(409,"ELECTIVE_CONFLICT",text);
    private static ContractException Denied()=>new(403,"ELECTIVE_SCOPE","Proposal unavailable in this scope.");

    private const string Roster = """
        FROM elective_proposals p
        JOIN vw_elective_proposal_roster s ON s.proposal_id=p.id
        """;

    private const string Visible = """
        SELECT p.id,p.department_id AS DepartmentId,p.academic_year_id AS AcademicYearId,
          d.department_name AS DepartmentName,c.course_name AS CourseName,b.branch_name AS BranchName,
          sem.semester_name AS SemesterName,ay.academic_year_name AS AcademicYearName,
          COALESCE(mine.branch_id,p.branch_id) AS BranchId,COALESCE(mine.semester_id,p.semester_id) AS SemesterId,p.title,p.revision,
          p.opens_at AS OpensAt,p.closes_at AS ClosesAt,p.published_group_id AS PublishedGroupId,
          IF(@Student AND p.stage='Preview','Open',p.stage) AS Stage
        FROM elective_proposals p
        JOIN departments d ON d.department_id=p.department_id AND d.college_id=p.college_id AND d.deleted_at IS NULL AND d.status=1
        LEFT JOIN courses c ON c.course_id=p.course_id AND c.college_id=p.college_id
        LEFT JOIN vw_elective_proposal_roster mine ON @Student=1 AND mine.proposal_id=p.id AND mine.user_id=@UserId
        LEFT JOIN branches b ON b.branch_id=COALESCE(mine.branch_id,p.branch_id) AND b.course_id=p.course_id AND b.department_id=p.department_id
        LEFT JOIN semesters sem ON sem.semester_id=COALESCE(mine.semester_id,p.semester_id) AND sem.branch_id=b.branch_id
        LEFT JOIN academicyears ay ON ay.academic_year_id=p.academic_year_id AND ay.college_id=p.college_id
        JOIN users u ON u.user_id=@UserId AND u.college_id=p.college_id AND u.status=1 AND u.deleted_at IS NULL
        WHERE p.college_id=@CollegeId AND (u.academic_year_restricted=0 OR EXISTS (
          SELECT 1 FROM user_academic_year_access y WHERE y.user_id=u.user_id AND y.college_id=p.college_id
            AND y.academic_year_id=p.academic_year_id))
        AND ((@Head AND d.hod_user_id=@UserId) OR (@Admin AND p.stage<>'Draft')
          OR (@Student AND p.stage IN ('Open','Preview','Final') AND UTC_TIMESTAMP(6)>=p.opens_at AND mine.student_id IS NOT NULL))
        """;

    private sealed class Session(MySqlConnection db,MySqlTransaction tx,ProposalActor actor,CancellationToken ct)
    {
        public CommandDefinition Sql(string sql,object? values=null)
        {
            var args=new DynamicParameters(new { actor.UserId,actor.CollegeId,
                Student=actor.Role==ProposalRole.Student,Head=actor.Role==ProposalRole.Head,Admin=actor.Role==ProposalRole.Admin });
            if(values!=null) args.AddDynamicParams(values);
            return new CommandDefinition(sql,args,tx,cancellationToken:ct);
        }
        public Task<int> Execute(string sql,object? args=null)=>db.ExecuteAsync(Sql(sql,args));
        public Task<T> One<T>(string sql,object? args=null)=>db.QuerySingleAsync<T>(Sql(sql,args));
        public async Task<List<T>> Rows<T>(string sql,object args)=>(await db.QueryAsync<T>(Sql(sql,args))).AsList();
        public async Task<Proposal> Find(long id,bool locked=false)
            => await db.QuerySingleOrDefaultAsync<Proposal>(Sql(Visible+" AND p.id=@id"+(locked?" FOR UPDATE OF p":""),new {id}))
                ?? throw Denied();

        public Task<int> Record(long id,string? note=null)=>Execute("""
            INSERT INTO elective_proposal_events(proposal_id,revision,actor_id,stage,note,recorded_at)
            SELECT id,revision,@UserId,stage,@note,UTC_TIMESTAMP(6) FROM elective_proposals WHERE id=@id
            """,new {id,note});
    }

    private async Task<object> Run(ProposalActor actor,CancellationToken ct,Func<Session,Task<object>> operation)
    {
        await using var db=await connections.OpenConnectionAsync(ct);
        await using var tx=await db.BeginTransactionAsync(IsolationLevel.RepeatableRead,ct);
        var result=await operation(new Session(db,tx,actor,ct));
        await tx.CommitAsync(ct);
        return result;
    }

    public Task<object> CatalogAsync(ProposalActor actor,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var subjects=await s.Rows<dynamic>($"""
                SELECT DISTINCT d.department_id AS departmentId,d.department_name AS departmentName,
                    y.academic_year_id AS academicYearId,y.academic_year_name AS academicYearName,
                    b.branch_id AS branchId,b.branch_name AS branchName,m.semester_id AS semesterId,
                    m.semester_name AS semesterName,t.subject_id AS subjectId,t.subject_name AS subjectName,t.subject_code AS subjectCode,t.credits
                FROM departments d
                JOIN users u ON u.user_id=@UserId AND u.college_id=d.college_id AND u.status=1 AND u.deleted_at IS NULL
                JOIN branches b ON b.department_id=d.department_id AND b.status=1 AND b.deleted_at IS NULL
                JOIN courses c ON c.course_id=b.course_id AND c.college_id=d.college_id AND c.status=1 AND c.deleted_at IS NULL
                JOIN semesters m ON m.branch_id=b.branch_id AND m.course_id=c.course_id AND m.status=1 AND m.is_archived=0
                JOIN academicyears y ON y.academic_year_id=m.academic_year_id AND y.college_id=d.college_id AND y.deleted_at IS NULL
                JOIN subject_semesters x ON x.semester_id=m.semester_id AND x.course_id=c.course_id AND x.branch_id=b.branch_id AND x.status=1
                JOIN subjects t ON t.subject_id=x.subject_id AND t.college_id=d.college_id AND t.status=1 AND t.deleted_at IS NULL
                WHERE {HodSql.Department} AND UPPER(TRIM(t.elective_type))='ELECTIVE'
                  AND (u.academic_year_restricted=0 OR EXISTS (SELECT 1 FROM user_academic_year_access a
                    WHERE a.user_id=u.user_id AND a.college_id=d.college_id AND a.academic_year_id=y.academic_year_id))
                ORDER BY academicYearId DESC,semesterId,subjectName
                """,new {});
            var faculty=await s.Rows<dynamic>($"""
                SELECT d.department_id AS departmentId,f.faculty_id AS facultyId,f.faculty_name AS facultyName
                FROM departments d JOIN faculty f ON f.department_id=d.department_id AND f.college_id=d.college_id
                JOIN users u ON u.user_id=@UserId AND u.college_id=d.college_id AND u.status=1 AND u.deleted_at IS NULL
                WHERE {HodSql.Department} AND f.status=1 AND f.deleted_at IS NULL ORDER BY f.faculty_name
                """,new {});
            var sections=await s.Rows<dynamic>($"""
                SELECT sec.section_id AS sectionId,sec.section_name AS sectionName,sec.semester_id AS semesterId,
                    sec.department_id AS departmentId,sec.academic_year_id AS academicYearId,sec.branch_id AS branchId
                FROM sections sec JOIN departments d ON d.department_id=sec.department_id AND d.college_id=sec.college_id
                JOIN users u ON u.user_id=@UserId AND u.college_id=d.college_id AND u.status=1 AND u.deleted_at IS NULL
                WHERE {HodSql.Department} AND sec.status=1 AND sec.is_archived=0 AND sec.deleted_at IS NULL
                  AND (u.academic_year_restricted=0 OR EXISTS(SELECT 1 FROM user_academic_year_access a
                    WHERE a.user_id=u.user_id AND a.college_id=d.college_id AND a.academic_year_id=sec.academic_year_id))
                ORDER BY sec.section_name
                """,new {});
            return new {subjects,faculty,sections};
        });

    public Task<object> SummaryAsync(ProposalActor actor,ProposalPage page,CancellationToken ct)
        => Run(actor,ct,async s=>await s.One<object>($"""
            SELECT COUNT(CASE WHEN p.Stage='Pending' THEN 1 END) AS pending,
                   COUNT(CASE WHEN p.Stage='Open' THEN 1 END) AS open,
                   COUNT(CASE WHEN p.Stage='Preview' THEN 1 END) AS preview,
                   COUNT(CASE WHEN p.Stage='Final' THEN 1 END) AS published
            FROM ({Visible}) p
            WHERE (@AcademicYearId IS NULL OR p.AcademicYearId=@AcademicYearId)
              AND (@DepartmentId IS NULL OR p.DepartmentId=@DepartmentId)
            """,new {page.AcademicYearId,page.DepartmentId}));

    public Task<object> ListAsync(ProposalActor actor,ProposalPage page,CancellationToken ct)
        => Run(actor,ct,async s=>await s.Rows<Proposal>(Visible+"""

            AND (@DepartmentId IS NULL OR p.department_id=@DepartmentId)
            AND (@AcademicYearId IS NULL OR p.academic_year_id=@AcademicYearId)
            ORDER BY p.id DESC LIMIT @offset,@Size
            """,new {page.DepartmentId,page.AcademicYearId,offset=(page.Page-1)*page.Size,page.Size}));

    public Task<object> DetailsAsync(ProposalActor actor,long id,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var proposal=await s.Find(id);
            var options=await s.Rows<dynamic>("""
                SELECT o.subject_id AS subjectId,b.subject_name AS subjectName,o.faculty_id AS facultyId,
                    f.faculty_name AS facultyName,o.capacity,o.minimum_intake AS minimumIntake,IF(@Student AND p.stage<>'Final',0,o.cancelled) AS cancelled,b.subject_code AS subjectCode,b.credits
                FROM elective_proposal_options o JOIN elective_proposals p ON p.id=o.proposal_id JOIN subjects b ON b.subject_id=o.subject_id AND b.college_id=@CollegeId
                JOIN faculty f ON f.faculty_id=o.faculty_id AND f.college_id=@CollegeId
                WHERE o.proposal_id=@id ORDER BY o.subject_id
                """,new {id});
            var sections=await s.Rows<dynamic>("""
                SELECT q.subject_id AS subjectId,q.section_id AS sectionId,sec.section_name AS sectionName,q.capacity
                FROM elective_section_capacities q JOIN sections sec ON sec.section_id=q.section_id AND sec.college_id=@CollegeId
                WHERE q.proposal_id=@id AND (@Student=0 OR EXISTS (
                    SELECT 1 FROM vw_elective_proposal_roster r WHERE r.proposal_id=@id AND r.user_id=@UserId AND r.section_id=q.section_id))
                ORDER BY q.section_id,q.subject_id
                """,new {id});
            if(actor.Role!=ProposalRole.Student)
            {
                var history=await s.Rows<dynamic>("""
                    SELECT revision,stage,note,actor_id AS actorId,recorded_at AS recordedAt
                    FROM elective_proposal_events WHERE proposal_id=@id ORDER BY revision
                    """,new {id});
                var branches=await s.Rows<dynamic>("""
                    SELECT t.branch_id AS branchId,b.branch_name AS branchName,t.semester_id AS semesterId
                    FROM vw_elective_terms t JOIN branches b ON b.branch_id=t.branch_id WHERE t.proposal_id=@id
                    """,new {id});
                return new {proposal,options,sections,history,branches};
            }
            var mine=await s.One<dynamic>("SELECT s.student_id AS studentId,CAST(v.rankings AS CHAR) AS preferences, "+
                "v.submitted_at AS submittedAt,IF(p.stage='Final',v.assigned_subject,NULL) AS subjectId, "+
                "IF(p.stage='Final',v.wait_position,NULL) AS waitPosition "+Roster+
                " LEFT JOIN elective_preferences v ON v.proposal_id=p.id AND v.student_id=s.student_id "+
                "WHERE p.id=@id AND s.user_id=@UserId",new {id});
            return new {proposal,options,sections,subjectIds=mine.preferences==null?Array.Empty<long>():JsonSerializer.Deserialize<long[]>((string)mine.preferences),
                submittedAt=mine.submittedAt,assignedSubjectId=mine.subjectId,waitPosition=mine.waitPosition};
        });

    private const string ValidOptions = """
        SELECT COUNT(*) FROM elective_proposal_options o JOIN elective_proposals p ON p.id=o.proposal_id
        JOIN subjects b ON b.subject_id=o.subject_id AND b.college_id=p.college_id AND b.deleted_at IS NULL
          AND b.status=1 AND UPPER(TRIM(b.elective_type))='ELECTIVE'
        JOIN faculty f ON f.faculty_id=o.faculty_id AND f.department_id=p.department_id AND f.college_id=p.college_id
          AND f.status=1 AND f.deleted_at IS NULL
        WHERE p.id=@id AND EXISTS (SELECT 1 FROM subject_semesters m WHERE m.subject_id=o.subject_id
          AND m.semester_id=p.semester_id AND m.branch_id=p.branch_id AND m.course_id=p.course_id AND m.status=1)
        """;

    private static async Task CheckOptions(Session s,long id)
    {
        if(await s.One<bool>("""
            SELECT EXISTS(SELECT 1 FROM elective_section_capacities q JOIN elective_proposals p ON p.id=q.proposal_id
              LEFT JOIN sections sec ON sec.section_id=q.section_id AND sec.college_id=p.college_id
                AND sec.department_id=p.department_id AND sec.academic_year_id=p.academic_year_id
                AND sec.course_id=p.course_id AND sec.branch_id=p.branch_id AND sec.semester_id=p.semester_id
                AND sec.status=1 AND sec.is_archived=0 AND sec.deleted_at IS NULL
              WHERE q.proposal_id=@id AND sec.section_id IS NULL)
            """,new {id})) throw Invalid("Choose active sections in this department, year, branch and semester.");
        int total=await s.One<int>("SELECT COUNT(*) FROM elective_proposal_options WHERE proposal_id=@id",new {id});
        if(total==0 || await s.One<int>(ValidOptions,new {id})!=total)
            throw Invalid("Check elective subject mappings and active department faculty.");
    }

    public Task<object> SaveAsync(ProposalActor actor,long? id,ProposalDraft draft,CancellationToken ct)
        => Run(actor,ct,async s=>{
            if(id.HasValue)
            {
                var current=await s.Find(id.Value,true);
                if(current.Revision!=draft.Revision || current.Stage is not ("Draft" or "Returned"))
                    throw Conflict("Reload the editable proposal.");
                if(await s.One<bool>("SELECT EXISTS(SELECT 1 FROM elective_preferences WHERE proposal_id=@id)",new {id}))
                    throw Conflict("Preferences already exist. Only selection dates may be rescheduled.");
                if(current.DepartmentId!=draft.DepartmentId || current.AcademicYearId!=draft.AcademicYearId)
                    throw Invalid("Department and academic year cannot change.");
            }
            var scope=new {draft.DepartmentId,draft.AcademicYearId,draft.BranchId,draft.SemesterId};
            var course=await s.Rows<long>($"""
                SELECT b.course_id FROM departments d JOIN branches b ON b.department_id=d.department_id
                JOIN courses c ON c.course_id=b.course_id AND c.college_id=d.college_id AND c.deleted_at IS NULL AND c.status=1
                JOIN semesters m ON m.course_id=b.course_id AND m.branch_id=b.branch_id AND m.status=1 AND m.is_archived=0
                WHERE d.department_id=@DepartmentId AND {HodSql.Department} AND {HodSql.Year}
                  AND b.branch_id=@BranchId AND b.status=1 AND b.deleted_at IS NULL AND m.semester_id=@SemesterId AND m.academic_year_id=@AcademicYearId FOR SHARE
                """,scope);
            if(course.Count!=1) throw Denied();
            var args=new {id,draft.DepartmentId,draft.AcademicYearId,draft.BranchId,draft.SemesterId,courseId=course[0],
                title=draft.Title.Trim(),opens=draft.OpensAt.UtcDateTime,closes=draft.ClosesAt.UtcDateTime};
            if(!id.HasValue)
                id=await s.One<long>("""
                    INSERT INTO elective_proposals(college_id,department_id,academic_year_id,course_id,branch_id,semester_id,
                        title,opens_at,closes_at,created_by)
                    VALUES(@CollegeId,@DepartmentId,@AcademicYearId,@courseId,@BranchId,@SemesterId,@title,@opens,@closes,@UserId);
                    SELECT LAST_INSERT_ID();
                    """,args);
            else
            {
                await s.Execute("""
                    UPDATE elective_proposals SET course_id=@courseId,branch_id=@BranchId,semester_id=@SemesterId,
                      title=@title,opens_at=@opens,closes_at=@closes,stage='Draft',revision=revision+1 WHERE id=@id
                    """,args);
                await s.Execute("DELETE FROM elective_proposal_options WHERE proposal_id=@id",new {id});
            }
            var extra=(draft.BranchIds??[]).Distinct().Where(b=>b!=draft.BranchId).ToArray();
            if(draft.Options.Any(o=>o.MinimumIntake<0 || o.MinimumIntake>o.Capacity))
                throw Invalid("Minimum intake must be between zero and capacity.");
            await s.Execute("DELETE FROM elective_proposal_branches WHERE proposal_id=@id",new {id});
            if(extra.Length>0)
            {
                if(draft.Options.Any(o=>o.Sections?.Length>0)) throw Invalid("Shared intake cannot use section quotas.");
                await s.Execute("""
                    INSERT INTO elective_proposal_branches(proposal_id,branch_id,semester_id)
                    SELECT p.id,b.branch_id,m.semester_id FROM elective_proposals p
                    JOIN semesters base_term ON base_term.semester_id=p.semester_id
                    JOIN branches b ON b.department_id=p.department_id AND b.course_id=p.course_id
                      AND b.status=1 AND b.deleted_at IS NULL
                    JOIN semesters m ON m.branch_id=b.branch_id AND m.course_id=p.course_id
                      AND m.academic_year_id=p.academic_year_id AND m.semester_number=base_term.semester_number
                      AND m.status=1 AND m.is_archived=0
                    WHERE p.id=@id AND b.branch_id IN @extra
                    """,new {id,extra});
                if(await s.One<int>("SELECT COUNT(*) FROM elective_proposal_branches WHERE proposal_id=@id",new {id})!=extra.Length)
                    throw Invalid("Every selected branch needs a matching active semester in the same department and course.");
            }
            await CheckWindow(s,id.Value);
            await s.Execute("""
                INSERT INTO elective_proposal_options(proposal_id,subject_id,faculty_id,capacity,minimum_intake)
                SELECT @id,j.subjectId,j.facultyId,j.capacity,j.minimumIntake FROM JSON_TABLE(@json,'$[*]' COLUMNS(
                    subjectId BIGINT PATH '$.SubjectId',facultyId BIGINT PATH '$.FacultyId',minimumIntake INT PATH '$.MinimumIntake',capacity INT PATH '$.Capacity')) j
                """,new {id,json=JsonSerializer.Serialize(draft.Options)});
            var quotas=draft.Options.SelectMany(o=>(o.Sections??[]).Select(q=>new {o.SubjectId,q.SectionId,q.Capacity})).ToArray();
            if(quotas.Length>0)
                await s.Execute("""
                    INSERT INTO elective_section_capacities(proposal_id,subject_id,section_id,capacity)
                    SELECT @id,j.subjectId,j.sectionId,j.capacity FROM JSON_TABLE(@json,'$[*]' COLUMNS(
                      subjectId BIGINT PATH '$.SubjectId',sectionId BIGINT PATH '$.SectionId',capacity INT PATH '$.Capacity')) j
                    """,new {id,json=JsonSerializer.Serialize(quotas)});
            await CheckOptions(s,id.Value);
            await s.Record(id.Value);
            return await s.Find(id.Value);
        });

    private static async Task CheckWindow(Session s,long id)
    {
        if(await s.One<bool>("""
            SELECT EXISTS(SELECT 1 FROM elective_proposals p JOIN vw_elective_terms t ON t.proposal_id=p.id
            JOIN semesters m ON m.semester_id=t.semester_id WHERE p.id=@id AND
            (DATE(DATE_ADD(p.opens_at,INTERVAL 330 MINUTE))<m.start_date
             OR DATE(DATE_ADD(p.closes_at,INTERVAL 330 MINUTE))>m.end_date))
            """,new {id})) throw Invalid("Choose dates inside the semester for every selected branch.");
    }

    public Task<object> RescheduleAsync(ProposalActor actor,long id,ProposalSchedule input,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var p=await s.Find(id,true);
            if(p.Revision!=input.Revision || p.Stage is not ("Draft" or "Pending" or "Returned" or "Approved" or "Open"))
                throw Conflict("Reload the proposal. Only pre-allocation dates can change.");
            var now=await s.One<DateTime>("SELECT UTC_TIMESTAMP(6)");
            if(input.ClosesAt.UtcDateTime<=now || (p.Stage=="Open" && p.ClosesAt>now))
                throw Conflict("An active selection window cannot be interrupted.");
            await s.Execute("""
                UPDATE elective_proposals SET opens_at=@opens,closes_at=@closes,stage='Pending',revision=revision+1
                WHERE id=@id
                """,new {id,opens=input.OpensAt.UtcDateTime,closes=input.ClosesAt.UtcDateTime});
            await CheckWindow(s,id);
            await s.Record(id,$"Rescheduled from {p.OpensAt:s} to {p.ClosesAt:s} UTC. {input.Note.Trim()}");
            return await s.Find(id);
        });

    public Task<object> PreferencesAsync(ProposalActor actor,long id,PreferenceInput input,CancellationToken ct)
        => Run(actor,ct,async s=>{
            await s.Find(id,true);
            var ids=await s.Rows<long>("SELECT subject_id FROM elective_proposal_options WHERE proposal_id=@id",new {id});
            if(input.SubjectIds.Except(ids).Any()) throw Invalid("Choose only offered electives.");
            var changed=await s.Execute("""
                INSERT INTO elective_preferences(proposal_id,student_id,rankings,submitted_at)
                SELECT p.id,s.student_id,@json,UTC_TIMESTAMP(6)
                """+" "+Roster+"""
                 WHERE p.id=@id AND s.user_id=@UserId AND p.stage='Open'
                   AND UTC_TIMESTAMP(6)>=p.opens_at AND UTC_TIMESTAMP(6)<p.closes_at
                 ON DUPLICATE KEY UPDATE rankings=@json,submitted_at=UTC_TIMESTAMP(6)
                """,new {id,json=JsonSerializer.Serialize(input.SubjectIds)});
            if(changed==0) throw Conflict("Selection window is closed.");
            return new {id,input.SubjectIds};
        });

    public Task<object> MonitorAsync(ProposalActor actor,long id,ProposalPage page,bool waitlistOnly,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var proposal=await s.Find(id);
            var args=new {id,waitlistOnly,offset=(page.Page-1)*page.Size,page.Size,page.SectionId};
            var joined=Roster+"""
                 LEFT JOIN elective_preferences v ON v.proposal_id=p.id AND v.student_id=s.student_id
                 WHERE p.id=@id AND (@SectionId IS NULL OR s.section_id=@SectionId)
                """;
            const string metrics="""
                COUNT(*) AS eligible,COUNT(v.student_id) AS submitted,COUNT(*)-COUNT(v.student_id) AS missing,
                COUNT(v.assigned_subject) AS allocated,COUNT(v.wait_position) AS waitlisted
                """;
            var counts=await s.One<dynamic>("SELECT "+metrics+" "+joined,args);
            var sections=await s.Rows<dynamic>("SELECT s.section_id AS sectionId,s.section_name AS sectionName,"+
                metrics+" "+joined+" GROUP BY s.section_id,s.section_name ORDER BY s.section_id",args);
            var students=await s.Rows<dynamic>("SELECT s.student_id AS studentId,s.full_name AS studentName,(SELECT branch_name FROM branches WHERE branch_id=s.branch_id) AS branchName,s.section_id AS sectionId, "+
                "s.section_name AS sectionName,CAST(v.rankings AS CHAR) AS rankings,v.submitted_at AS submittedAt,v.assigned_subject AS subjectId,v.wait_position AS waitPosition "+
                joined+" AND (@waitlistOnly=0 OR v.wait_position IS NOT NULL) ORDER BY v.wait_position,s.student_id LIMIT @offset,@Size",args);
            var demand=await s.Rows<dynamic>("""
                SELECT o.subject_id AS subjectId,o.minimum_intake AS minimumIntake,o.cancelled,IF(@SectionId IS NULL,o.capacity,q.capacity) AS capacity,
                  COUNT(IF(v.rankings->>'$[0]'=o.subject_id,1,NULL)) AS firstChoices,
                  COUNT(IF(v.assigned_subject=o.subject_id,1,NULL)) AS allocated
                FROM elective_proposal_options o
                LEFT JOIN elective_section_capacities q ON q.proposal_id=o.proposal_id AND q.subject_id=o.subject_id AND q.section_id=@SectionId
                LEFT JOIN vw_elective_proposal_roster r ON r.proposal_id=o.proposal_id AND (@SectionId IS NULL OR r.section_id=@SectionId)
                LEFT JOIN elective_preferences v ON v.proposal_id=r.proposal_id AND v.student_id=r.student_id
                WHERE o.proposal_id=@id GROUP BY o.subject_id,o.minimum_intake,o.cancelled,o.capacity,q.capacity ORDER BY o.subject_id
                """,args);
            return new {proposal,counts,demand,students,sections};
        });

    private sealed class Vote
    {
        public long StudentId { get; init; }
        public long? SectionId { get; init; }
        public string Rankings { get; init; }="";
        public long? Assigned { get; init; }
        public int? Position { get; init; }
        public string? LiveStatus { get; init; }
        public long? LiveSubject { get; init; }
    }

    private static async Task Allocate(Session s,long id,long? groupId=null,bool verify=false)
    {
        var votes=await s.Rows<Vote>("""
            SELECT v.student_id AS StudentId,r.section_id AS SectionId,CAST(v.rankings AS CHAR) AS Rankings,
              v.assigned_subject AS Assigned,v.wait_position AS Position,e.allocation_status AS LiveStatus,e.subject_id AS LiveSubject
            FROM elective_preferences v JOIN vw_elective_proposal_roster r
              ON r.proposal_id=v.proposal_id AND r.student_id=v.student_id
            LEFT JOIN elective_allocations e ON e.elective_group_id=@groupId AND e.student_id=v.student_id
            WHERE v.proposal_id=@id ORDER BY v.submitted_at,v.student_id
            """,new {id,groupId});
        var quotas=await s.Rows<dynamic>("""
            SELECT o.subject_id AS subjectId,IFNULL(q.section_id,0) AS sectionId,IF(o.cancelled=1,0,COALESCE(q.capacity,o.capacity)) AS capacity
            FROM elective_proposal_options o LEFT JOIN elective_section_capacities q
              ON q.proposal_id=o.proposal_id AND q.subject_id=o.subject_id WHERE o.proposal_id=@id
            """,new {id});
        var seats=new List<Seat>();
        foreach(var pool in quotas.GroupBy(q=>(long)q.sectionId))
        {
            var remaining=pool.ToDictionary(x=>(long)x.subjectId,x=>(int)x.capacity);
            var ballots=new List<Ballot>();
            foreach(var v in votes.Where(v=>pool.Key==0 || v.SectionId==pool.Key))
            {
                if(groupId.HasValue && v.LiveStatus!=null)
                {
                    if(v.LiveStatus=="CANCELLED") continue;
                    if(v.LiveStatus is not ("CONFIRMED" or "ALLOCATED") || v.LiveSubject!=v.Assigned ||
                       !v.Assigned.HasValue || remaining.GetValueOrDefault(v.Assigned.Value)<=0)
                        throw Conflict("Resolve changes to published seats before promoting the waitlist.");
                    remaining[v.Assigned.Value]--;
                    seats.Add(new(v.StudentId,v.Assigned,null));
                    continue;
                }
                ballots.Add(new(v.StudentId,JsonSerializer.Deserialize<long[]>(v.Rankings)!));
            }
            if(groupId.HasValue)
            {
                // Preserve confirmed seats. Fill vacancies in submission order within each section.
                int position=0;
                foreach(var ballot in ballots)
                {
                    var choice=ballot.Rankings.FirstOrDefault(x=>remaining.GetValueOrDefault(x)>0);
                    if(choice>0) remaining[choice]--;
                    seats.Add(choice>0 ? new(ballot.StudentId,choice,null) : new(ballot.StudentId,null,++position));
                }
            }
            else seats.AddRange(ElectiveProposalService.Allocate(ballots,remaining));
        }
        if(!groupId.HasValue && seats.Any(seat=>seat.SubjectId.HasValue))
        {
            if(await s.One<bool>("""
                SELECT EXISTS(SELECT 1 FROM elective_proposals p
                    JOIN vw_elective_live_seats e ON e.college_id=p.college_id
                      AND e.academic_year_id=p.academic_year_id
                    JOIN vw_elective_proposal_roster r ON r.proposal_id=p.id AND r.student_id=e.student_id AND r.semester_id=e.semester_id
                    JOIN JSON_TABLE(@json,'$[*]' COLUMNS(studentId BIGINT PATH '$.StudentId',subjectId BIGINT PATH '$.SubjectId')) j
                      ON j.studentId=e.student_id AND j.subjectId=e.subject_id
                    WHERE p.id=@id)
                """,new {id,json=JsonSerializer.Serialize(seats)}))
                throw Conflict("A student already holds this elective in the same term. Resolve the duplicate before publication.");
        }
        if(verify)
        {
            var current=votes.ToDictionary(v=>v.StudentId);
            if(seats.Any(x=>current[x.StudentId].Assigned!=x.SubjectId || current[x.StudentId].Position!=x.WaitPosition)
                || seats.Count!=await s.One<int>("SELECT COUNT(*) FROM elective_preferences WHERE proposal_id=@id AND (assigned_subject IS NOT NULL OR wait_position IS NOT NULL)",new {id}))
                throw Conflict("Enrollment changed. Recalculate and verify the preview.");
            return;
        }
        if(groupId.HasValue && votes.Count(v=>v.LiveStatus is "ALLOCATED" or "CONFIRMED")!=
            await s.One<int>("SELECT COUNT(*) FROM elective_allocations WHERE elective_group_id=@groupId AND allocation_status IN ('ALLOCATED','CONFIRMED')",new {groupId}))
            throw Conflict("Resolve out-of-scope live allocations before promoting the waitlist.");
        await s.Execute("""
            UPDATE elective_preferences v LEFT JOIN JSON_TABLE(@json,'$[*]' COLUMNS(
                studentId BIGINT PATH '$.StudentId',subjectId BIGINT PATH '$.SubjectId',pos INT PATH '$.WaitPosition')) j
              ON v.student_id=j.studentId
            SET v.assigned_subject=j.subjectId,v.wait_position=j.pos WHERE v.proposal_id=@id
            """,new {id,json=JsonSerializer.Serialize(seats)});
        if(groupId.HasValue)
        {
            await s.Execute("""
                UPDATE student_elective_selections sel JOIN elective_allocations e
                  ON e.elective_group_id=sel.elective_group_id AND e.student_id=sel.student_id
                SET sel.selection_status='CANCELLED'
                WHERE e.elective_group_id=@groupId AND e.allocation_status='CANCELLED'
                """,new {groupId});
            await WriteSeats(s,id,groupId.Value);
        }
    }

    private static async Task<long> PublishResults(Session s,long id)
    {
        await Allocate(s,id,verify:true);
        // Closed group blocks the legacy single-selection endpoint from accepting new ballots.
        var groupId=await s.One<long>("""
            INSERT INTO elective_groups(college_id,group_code,group_name,course_id,branch_id,semester_id,academic_year_id,
                min_selections,max_selections,status,created_by)
            SELECT college_id,CONCAT('HOD-',id),title,course_id,branch_id,semester_id,academic_year_id,1,1,0,@UserId
            FROM elective_proposals WHERE id=@id;
            SELECT LAST_INSERT_ID();
            """,new {id});
        await s.Execute("""
            INSERT INTO elective_group_subjects(elective_group_id,subject_id,display_order,created_by)
            SELECT @groupId,subject_id,ROW_NUMBER() OVER(ORDER BY subject_id),@UserId
            FROM elective_proposal_options WHERE proposal_id=@id AND cancelled=0
            """,new {id,groupId});
        await WriteSeats(s,id,groupId);
        return groupId;
    }

    private static async Task WriteSeats(Session s,long id,long groupId)
    {
        await s.Execute("""
            INSERT INTO student_elective_selections(student_id,elective_group_id,subject_id,academic_year_id,semester_id,
                selection_status,selected_at,created_by)
            SELECT v.student_id,@groupId,v.assigned_subject,p.academic_year_id,r.semester_id,'ALLOCATED',v.submitted_at,NULLIF(@UserId,0)
            FROM elective_preferences v JOIN elective_proposals p ON p.id=v.proposal_id
            JOIN vw_elective_proposal_roster r ON r.proposal_id=p.id AND r.student_id=v.student_id
            WHERE p.id=@id AND v.assigned_subject IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM student_elective_selections prev WHERE prev.elective_group_id=@groupId AND prev.student_id=v.student_id)
            """,new {id,groupId});
        await s.Execute("""
            INSERT INTO elective_allocations(selection_id,student_id,elective_group_id,subject_id,academic_year_id,
                semester_id,allocation_status,allocated_by,created_by)
            SELECT selection_id,student_id,elective_group_id,subject_id,academic_year_id,semester_id,'ALLOCATED',NULLIF(@UserId,0),NULLIF(@UserId,0)
            FROM student_elective_selections sel WHERE elective_group_id=@groupId AND selection_status='ALLOCATED'
              AND NOT EXISTS (SELECT 1 FROM elective_allocations prev WHERE prev.elective_group_id=@groupId AND prev.student_id=sel.student_id)
            """,new {groupId});

        const string placements="""
            FROM elective_proposals p
            JOIN elective_allocations e ON e.elective_group_id=@groupId AND e.allocation_status IN ('ALLOCATED','CONFIRMED')
            JOIN elective_proposal_options o ON o.proposal_id=p.id AND o.subject_id=e.subject_id
            JOIN vw_elective_proposal_roster r ON r.proposal_id=p.id AND r.student_id=e.student_id AND r.semester_id=e.semester_id
            """;
        var args=new {id,groupId};
        await s.Execute("""
            INSERT INTO subject_course_branches(subject_id,course_id,branch_id,created_by)
            SELECT DISTINCT o.subject_id,p.course_id,r.branch_id,p.created_by
            """+" "+placements+"""
             WHERE p.id=@id AND NOT EXISTS(SELECT 1 FROM subject_course_branches x
               WHERE x.subject_id=o.subject_id AND x.course_id=p.course_id AND x.branch_id=r.branch_id)
            """,args);
        await s.Execute("""
            INSERT INTO subject_semesters(subject_id,course_id,branch_id,semester_id,created_by)
            SELECT DISTINCT o.subject_id,p.course_id,r.branch_id,r.semester_id,p.created_by
            """+" "+placements+"""
             WHERE p.id=@id AND NOT EXISTS(SELECT 1 FROM subject_semesters x
               WHERE x.subject_id=o.subject_id AND x.semester_id=r.semester_id)
            """,args);
        const string match="""
            a.subject_id=o.subject_id AND a.semester_id=r.semester_id AND a.branch_id=r.branch_id
            AND a.academic_year_id=p.academic_year_id AND (a.section_id<=>r.section_id)
            AND a.status=1 AND a.deleted_at IS NULL AND a.allocation_type='TEACHING'
            """;
        if(await s.One<bool>("SELECT EXISTS(SELECT 1 "+placements+" JOIN faculty_subject_allocations a ON "+match+
            " WHERE p.id=@id AND a.is_primary_faculty=1 AND a.faculty_id<>o.faculty_id)",args))
            throw Conflict("Resolve the existing primary faculty assignment before publishing.");
        await s.Execute("""
            INSERT INTO faculty_subject_allocations(faculty_id,course_id,branch_id,semester_id,section_id,subject_id,academic_year_id,created_by)
            SELECT DISTINCT o.faculty_id,p.course_id,r.branch_id,r.semester_id,r.section_id,o.subject_id,p.academic_year_id,p.created_by
            """+" "+placements+" WHERE p.id=@id AND NOT EXISTS(SELECT 1 FROM faculty_subject_allocations a WHERE "+match+
            " AND a.faculty_id=o.faculty_id)",args);
        await s.Execute("""
            INSERT INTO faculty_module_notifications(college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id)
            SELECT DISTINCT p.college_id,o.faculty_id,'subjects','Elective assigned',
                CONCAT(sub.subject_name,' - ',p.title,' - ',b.branch_name,COALESCE(CONCAT(' / ',r.section_name),'')),
                '/faculty-portal/subjects','faculty_subject_allocation',a.allocation_id
            """+" "+placements+" JOIN faculty_subject_allocations a ON "+match+"""
             AND a.faculty_id=o.faculty_id
            JOIN subjects sub ON sub.subject_id=o.subject_id JOIN branches b ON b.branch_id=r.branch_id
            WHERE p.id=@id AND NOT EXISTS(SELECT 1 FROM faculty_module_notifications n
                WHERE n.entity_type='faculty_subject_allocation' AND n.entity_id=a.allocation_id AND n.faculty_id=o.faculty_id)
            """,args);
    }

    // Actor 0 identifies automated events. Each proposal is locked and checked again
    // so multiple application instances cannot promote the same vacancy twice.
    public async Task PromoteWaitlistAsync(long collegeId,CancellationToken ct)
    {
        await using var db=await connections.OpenConnectionForCollegeAsync(collegeId,ct);
        if(await db.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT COUNT(*) FROM information_schema.views
            WHERE table_schema=DATABASE() AND table_name='vw_elective_proposal_roster'
            """,cancellationToken:ct))==0) return;

        const string vacancies="""
            SELECT p.id FROM elective_proposals p
            WHERE p.college_id=@collegeId AND p.stage='Final'
              AND EXISTS (SELECT 1 FROM elective_allocations e JOIN elective_preferences v
                ON v.proposal_id=p.id AND v.student_id=e.student_id AND v.assigned_subject=e.subject_id
                WHERE e.elective_group_id=p.published_group_id AND e.allocation_status='CANCELLED')
            """;
        var ids=await db.QueryAsync<long>(new CommandDefinition(vacancies,new {collegeId},cancellationToken:ct));
        ContractException? conflict=null;
        foreach(var id in ids)
        {
            await using var tx=await db.BeginTransactionAsync(IsolationLevel.RepeatableRead,ct);
            var s=new Session(db,tx,new ProposalActor(collegeId,0,ProposalRole.Head),ct);
            try
            {
                var groupId=await db.QuerySingleOrDefaultAsync<long?>(s.Sql("""
                    SELECT published_group_id FROM elective_proposals
                    WHERE id=@id AND college_id=@CollegeId AND stage='Final' FOR UPDATE
                    """,new {id}));
                if(!groupId.HasValue) continue;
                await s.Rows<long>("SELECT allocation_id FROM elective_allocations WHERE elective_group_id=@groupId FOR UPDATE",new {groupId});
                if((await s.Rows<long>(vacancies+" AND p.id=@id",new {id})).Count==0) continue;
                await CheckOptions(s,id);
                await Allocate(s,id,groupId);
                await s.Execute("UPDATE elective_proposals SET revision=revision+1 WHERE id=@id",new {id});
                await s.Record(id,"Automatic waitlist update after cancellation.");
                await tx.CommitAsync(ct);
            }
            catch(ContractException ex)
            {
                // Keep other proposals processing even if this roster needs reconciliation.
                await tx.RollbackAsync(ct);
                conflict=ex;
            }
        }
        if(conflict!=null) throw conflict;
    }

    public Task<object> MoveAsync(ProposalActor actor,long id,ProposalAction action,ProposalStep input,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var p=await s.Find(id,true);
            if(p.Revision!=input.Revision) throw Conflict("Reload the proposal before changing it.");
            var now=await s.One<DateTime>("SELECT UTC_TIMESTAMP(6)");
            var stage=(p.Stage,action) switch {
                ("Draft" or "Returned",ProposalAction.Submit) when now<p.ClosesAt=>"Pending",
                ("Pending",ProposalAction.Approve) when now<p.ClosesAt=>"Approved",
                ("Pending",ProposalAction.Return)=>"Returned",
                ("Pending",ProposalAction.Reject)=>"Rejected",
                ("Approved",ProposalAction.Publish) when now<p.ClosesAt=>"Open",
                ("Open",ProposalAction.Allocate) when now>=p.ClosesAt=>"Preview",
                ("Preview",ProposalAction.Recalculate)=>"Preview",
                ("Final",ProposalAction.Recalculate)=>"Final",
                ("Preview",ProposalAction.Finalize)=>"Final",
                _=>throw Conflict("Action unavailable at this stage or time.")
            };
            if(actor.Role==ProposalRole.Admin && await s.One<bool>(
                "SELECT created_by=@UserId FROM elective_proposals WHERE id=@id",new {id}))
                throw Denied();
            if(action is ProposalAction.Submit or ProposalAction.Approve or ProposalAction.Publish) await CheckWindow(s,id);
            if(stage is not ("Returned" or "Rejected")) await CheckOptions(s,id);
            if(input.CancelSubjectIds is {Length:>0} cancel)
            {
                if(p.Stage!="Preview" || action!=ProposalAction.Recalculate || string.IsNullOrWhiteSpace(input.Note))
                    throw Invalid("Provide a reason to cancel options during preview.");
                var active=await s.Rows<long>("SELECT subject_id FROM elective_proposal_options WHERE proposal_id=@id AND cancelled=0",new {id});
                if(cancel.Except(active).Any() || !active.Except(cancel).Any()) throw Invalid("Keep at least one active option.");
                await s.Execute("UPDATE elective_proposal_options SET cancelled=1 WHERE proposal_id=@id AND subject_id IN @cancel",new {id,cancel});
            }
            if(action==ProposalAction.Finalize)
            {
                if(!await s.One<bool>("SELECT EXISTS(SELECT 1 FROM elective_preferences WHERE proposal_id=@id AND assigned_subject IS NOT NULL)",new {id}))
                    throw Conflict("No students have been assigned.");
                if((!input.ApproveLowIntake || string.IsNullOrWhiteSpace(input.Note)) && await s.One<bool>("""
                    SELECT EXISTS(SELECT 1 FROM elective_proposal_options o WHERE proposal_id=@id AND cancelled=0
                      AND minimum_intake>(SELECT COUNT(*) FROM elective_preferences v
                        WHERE v.proposal_id=o.proposal_id AND v.assigned_subject=o.subject_id))
                    """,new {id})) throw Conflict("Approve low intake with a reason or cancel and recalculate.");
            }
            if(stage=="Preview") await Allocate(s,id);
            long? groupId=p.PublishedGroupId;
            if(action==ProposalAction.Finalize) groupId=await PublishResults(s,id);
            if(action==ProposalAction.Recalculate && stage=="Final")
            {
                if(!groupId.HasValue) throw Conflict("Missing published group.");
                await s.Rows<long>("SELECT allocation_id FROM elective_allocations WHERE elective_group_id=@groupId FOR UPDATE",new {groupId});
                await Allocate(s,id,groupId);
            }
            await s.Execute("""
                UPDATE elective_proposals SET stage=@stage,revision=revision+1,published_group_id=@groupId WHERE id=@id
                """,new {id,stage,groupId});
            await s.Record(id,input.Note?.Trim());
            return new {id,stage,revision=input.Revision+1,groupId};
        });
}
