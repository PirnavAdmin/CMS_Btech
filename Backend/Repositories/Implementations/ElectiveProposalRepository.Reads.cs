using System.Data;
using BTech.DTOs.Electives;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed partial class ElectiveProposalRepository
{
    // Reuse the academic snapshot without invoking profile provisioning on a read.
    public async Task<object> StudentAsync(ProposalActor actor,long studentId,ProposalPage page,CancellationToken ct)
    {
        await using var db = await connections.OpenConnectionAsync(ct);
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.RepeatableRead,ct);
        var profile = await db.QuerySingleOrDefaultAsync<dynamic>(new CommandDefinition("""
            SELECT st.student_id AS studentId,st.college_id AS collegeId,st.academic_year_id AS academicYearId,
                c.course_name AS course,d.department_name AS department,b.branch_name AS branch,y.academic_year_name AS academicYear
            FROM students st
            JOIN users u ON u.user_id=@UserId AND u.college_id=st.college_id AND u.status=1 AND u.deleted_at IS NULL
            LEFT JOIN courses c ON c.course_id=st.course_id AND c.college_id=st.college_id
            LEFT JOIN branches b ON b.branch_id=st.branch_id AND b.course_id=c.course_id
            LEFT JOIN departments d ON d.department_id=b.department_id AND d.college_id=st.college_id
            LEFT JOIN academicyears y ON y.academic_year_id=st.academic_year_id AND y.college_id=st.college_id
            WHERE st.student_id=@studentId AND st.college_id=@CollegeId AND st.deleted_at IS NULL
              AND (@AcademicYearId IS NULL OR st.academic_year_id=@AcademicYearId)
              AND (u.academic_year_restricted=0 OR EXISTS(SELECT 1 FROM user_academic_year_access a
                  WHERE a.user_id=u.user_id AND a.college_id=st.college_id AND a.academic_year_id=st.academic_year_id))
            """,new {actor.UserId,actor.CollegeId,studentId,page.AcademicYearId},tx,cancellationToken:ct)) ?? throw Denied();
        var snapshot=(await StudentAcademicSnapshotResolver.LoadSnapshotsAsync(db,[studentId],[],tx)).SingleOrDefault();
        await tx.CommitAsync(ct);
        return new {profile.course,profile.department,profile.branch,profile.academicYear,
            semester=snapshot?.SemesterName,section=snapshot?.SectionName,
            rollNumber=snapshot?.RollNumber,registrationNumber=snapshot?.RegistrationNumber};
    }

    public Task<object> RecordsAsync(ProposalActor actor,ProposalPage page,CancellationToken ct)
        => Run(actor,ct,async s=>{
            var args=new {page.AcademicYearId,page.DepartmentId};
            // One row per submitted ballot. Final seats come from the published group only.
            var ballots=await s.Rows<dynamic>($"""
                SELECT p.id AS proposalId,p.Title AS groupName,p.Stage AS stage,p.PublishedGroupId AS electiveGroupId,
                    g.group_code AS groupCode,st.college_id AS collegeId,st.student_id AS studentId,
                    st.full_name AS studentName,st.student_code AS studentCode,v.submitted_at AS selectedAt,
                    choices.preferences,sub.subject_id AS subjectId,sub.subject_code AS subjectCode,
                    sub.subject_name AS subjectName,sub.credits,e.allocated_at AS allocatedAt,
                    IF(p.Stage='Final',v.wait_position,NULL) AS waitPosition,
                    CASE WHEN p.Stage<>'Final' THEN 'Submitted'
                         WHEN e.allocation_status IS NOT NULL THEN e.allocation_status
                         WHEN v.wait_position IS NOT NULL THEN 'Waitlisted' ELSE 'Unallocated' END AS allocationStatus
                FROM ({Visible}) p
                JOIN elective_preferences v ON v.proposal_id=p.id
                JOIN students st ON st.student_id=v.student_id AND st.college_id=@CollegeId AND st.deleted_at IS NULL
                LEFT JOIN elective_groups g ON g.elective_group_id=p.PublishedGroupId AND g.college_id=@CollegeId
                LEFT JOIN elective_allocations e ON e.elective_group_id=g.elective_group_id AND e.student_id=v.student_id
                LEFT JOIN subjects sub ON sub.subject_id=e.subject_id AND sub.college_id=@CollegeId
                JOIN LATERAL (
                    SELECT GROUP_CONCAT(CONCAT(j.pos,'. ',t.subject_code,' - ',t.subject_name)
                        ORDER BY j.pos SEPARATOR ' > ') AS preferences
                    FROM JSON_TABLE(v.rankings,'$[*]' COLUMNS(pos FOR ORDINALITY,sid BIGINT PATH '$')) j
                    JOIN subjects t ON t.subject_id=j.sid AND t.college_id=@CollegeId
                ) choices ON TRUE
                WHERE p.Stage IN ('Open','Preview','Final')
                  AND (@AcademicYearId IS NULL OR p.AcademicYearId=@AcademicYearId)
                  AND (@DepartmentId IS NULL OR p.DepartmentId=@DepartmentId)
                ORDER BY p.id DESC,v.submitted_at,st.student_id
                """,args);
            var legacy=await s.Rows<dynamic>("""
                SELECT sel.selection_id AS selectionId,sel.selected_at AS selectedAt,t.credits
                FROM student_elective_selections sel
                JOIN elective_groups g ON g.elective_group_id=sel.elective_group_id AND g.college_id=@CollegeId AND g.deleted_at IS NULL
                JOIN subjects t ON t.subject_id=sel.subject_id AND t.college_id=g.college_id
                JOIN students st ON st.student_id=sel.student_id AND st.college_id=g.college_id AND st.deleted_at IS NULL
                JOIN users u ON u.user_id=@UserId AND u.college_id=g.college_id AND u.status=1 AND u.deleted_at IS NULL
                WHERE (@AcademicYearId IS NULL OR sel.academic_year_id=@AcademicYearId)
                  AND (@DepartmentId IS NULL OR EXISTS (SELECT 1 FROM branches b WHERE b.branch_id=g.branch_id AND b.department_id=@DepartmentId))
                  AND (u.academic_year_restricted=0 OR EXISTS(SELECT 1 FROM user_academic_year_access y
                    WHERE y.user_id=u.user_id AND y.college_id=g.college_id AND y.academic_year_id=sel.academic_year_id))
                  AND NOT EXISTS(SELECT 1 FROM elective_proposals p WHERE p.published_group_id=g.elective_group_id)
                """,args);
            return new {ballots,legacy};
        });
}
