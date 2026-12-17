using BTech.MultiTenancy;
using Dapper;

namespace BTech.Services;

internal static class ResultPublication
{
    internal sealed record Outcome(int PublishedCount, int StudentCount, int AlreadyPublishedCount);
    private sealed record Mark(long MarkId, long StudentId, long SubjectId, long? SectionId,
        decimal MaximumMarks, decimal MarksObtained, string WorkflowStatus);
    private sealed record Schedule(long ScheduleId, long SubjectId, long? SectionId,
        decimal? MaximumMarks, decimal? PassingMarks);
    private sealed class Grade
    {
        public long GradeId { get; init; }
        public decimal Minimum { get; init; }
        public decimal Maximum { get; init; }
        public bool IsPass { get; init; }
    }

    private sealed class ExistingResult
    {
        public long ResultId { get; init; }
        public long ScheduleId { get; init; }
        public long SubjectId { get; init; }
        public long StudentId { get; init; }
        public decimal MaximumMarks { get; init; }
        public decimal MarksObtained { get; init; }
        public string ResultStatus { get; init; } = "";
        public bool IsAbsent { get; init; }
        public DateTime? PublishedAt { get; init; }
        public bool IsActive { get; init; }
        public DateTime? DeletedAt { get; init; }
    }

    internal static async Task<Outcome> PublishAsync(ITenantConnectionFactory factory, long examId,
        long collegeId, long actorId, string correlationId, CancellationToken ct)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);
        var scope = new { ExamId = examId, CollegeId = collegeId };
        CommandDefinition Command(string sql, object parameters) =>
            new(sql, parameters, transaction, cancellationToken: ct);

        // Serialize publication of the same examination and keep approval changes outside this transaction.
        var exam = await connection.ExecuteScalarAsync<long?>(Command("""
            SELECT exam_id FROM exams
            WHERE exam_id = @ExamId AND college_id = @CollegeId AND status = 1 AND deleted_at IS NULL
            FOR UPDATE
            """, scope));
        if (!exam.HasValue)
            throw new ContractException(404, "EXAM_NOT_FOUND", "The examination is unavailable in the selected college.");

        var marks = (await connection.QueryAsync<Mark>(Command("""
            SELECT m.mark_id AS MarkId, m.student_id AS StudentId, m.subject_id AS SubjectId,
                   m.section_id AS SectionId, m.max_marks AS MaximumMarks,
                   m.marks_obtained AS MarksObtained, m.workflow_status AS WorkflowStatus
            FROM student_marks m
            JOIN students s ON s.student_id = m.student_id AND s.college_id = @CollegeId AND s.deleted_at IS NULL
            WHERE m.exam_id = @ExamId AND (m.college_id = @CollegeId OR m.college_id IS NULL)
              AND m.status = 1 AND m.deleted_at IS NULL
            ORDER BY m.mark_id
            FOR UPDATE
            """, scope))).AsList();
        if (marks.Count == 0)
            throw Conflict("NO_MARKS_TO_PUBLISH", "Enter and approve marks for this examination before publishing.");
        if (marks.Any(mark => !string.Equals(mark.WorkflowStatus, "APPROVED", StringComparison.OrdinalIgnoreCase)))
            throw Conflict("MARKS_AWAITING_APPROVAL", "Approve all recorded marks for this examination before publishing.");

        var schedules = (await connection.QueryAsync<Schedule>(Command("""
            SELECT exam_schedule_id AS ScheduleId, subject_id AS SubjectId, section_id AS SectionId,
                   maximum_marks AS MaximumMarks, passing_marks AS PassingMarks
            FROM exam_schedules
            WHERE exam_id = @ExamId AND status = 1 AND deleted_at IS NULL
            FOR UPDATE
            """, scope))).ToLookup(schedule => (schedule.SubjectId, schedule.SectionId));

        var grades = (await connection.QueryAsync<Grade>(Command("""
            SELECT grade_id AS GradeId, min_percentage AS Minimum, max_percentage AS Maximum, is_pass AS IsPass
            FROM grades WHERE college_id = @CollegeId AND status = 1 AND deleted_at IS NULL
            FOR SHARE
            """, scope))).AsList();

        var results = (await connection.QueryAsync<ExistingResult>(Command("""
            SELECT r.result_id AS ResultId, r.exam_schedule_id AS ScheduleId, es.subject_id AS SubjectId,
                   r.student_id AS StudentId, r.maximum_marks AS MaximumMarks,
                   r.marks_obtained AS MarksObtained, r.result_status AS ResultStatus, r.is_absent AS IsAbsent,
                   r.published_at AS PublishedAt, r.status AS IsActive, r.deleted_at AS DeletedAt
            FROM exam_results r
            JOIN exam_schedules es ON es.exam_schedule_id = r.exam_schedule_id
            WHERE es.exam_id = @ExamId
            ORDER BY r.attempt_number DESC
            FOR UPDATE
            """, scope))).ToLookup(result => (result.SubjectId, result.StudentId));

        var published = 0;
        var alreadyPublished = 0;
        var students = new HashSet<long>();
        foreach (var mark in marks)
        {
            var candidates = schedules[(mark.SubjectId, mark.SectionId)].ToList();
            if (candidates.Count == 0 && mark.SectionId.HasValue)
                candidates = schedules[(mark.SubjectId, null)].ToList();
            if (candidates.Count != 1)
                throw Conflict("EXAM_SCHEDULE_REQUIRED", $"Configure one matching exam schedule for subject {mark.SubjectId} and its section before publishing.");

            var schedule = candidates[0];
            var subjectResults = results[(mark.SubjectId, mark.StudentId)];
            if (subjectResults.Any(result => result.ScheduleId != schedule.ScheduleId &&
                result.IsActive && !result.DeletedAt.HasValue))
                throw Conflict("RESULT_SCHEDULE_CONFLICT", $"Review the result already recorded under another schedule for mark {mark.MarkId}.");

            var attempts = subjectResults.Where(result => result.ScheduleId == schedule.ScheduleId).ToList();
            var existing = attempts.FirstOrDefault(result => !result.DeletedAt.HasValue);
            if (existing is null && attempts.Count > 0)
                throw Conflict("RESULT_RECORD_CONFLICT", $"Review the removed result for mark {mark.MarkId} before publishing.");
            if (existing is not null &&
                (!existing.IsActive || existing.ResultStatus == "WITHHELD" ||
                 existing.MaximumMarks != mark.MaximumMarks || existing.MarksObtained != mark.MarksObtained))
                throw Conflict("RESULT_RECORD_CONFLICT", $"Review the existing result for mark {mark.MarkId}. Its status or marks conflict with publication.");

            students.Add(mark.StudentId);
            if (existing?.PublishedAt is not null)
            {
                if (existing.ResultStatus == "PENDING")
                    throw Conflict("RESULT_RECORD_CONFLICT", $"Review the pending result for mark {mark.MarkId} before publishing.");
                alreadyPublished++;
                continue;
            }
            if (existing is { IsAbsent: true } || existing?.ResultStatus == "ABSENT")
                throw Conflict("ABSENCE_REQUIRES_REVIEW", $"Review the recorded absence for mark {mark.MarkId} before publishing.");

            if (mark.MaximumMarks <= 0 || mark.MarksObtained < 0 || mark.MarksObtained > mark.MaximumMarks ||
                (schedule.MaximumMarks.HasValue && schedule.MaximumMarks.Value != mark.MaximumMarks) ||
                schedule.PassingMarks < 0 || schedule.PassingMarks > mark.MaximumMarks)
                throw Conflict("INVALID_APPROVED_MARKS", $"Review the approved marks and schedule settings for mark {mark.MarkId}.");

            var percentage = Math.Round(mark.MarksObtained * 100 / mark.MaximumMarks, 2, MidpointRounding.AwayFromZero);
            var matchingGrades = grades.Where(grade => percentage >= grade.Minimum && percentage <= grade.Maximum).ToList();
            if (matchingGrades.Count != 1)
                throw Conflict("GRADE_RULE_REQUIRED", $"Configure one active grade band in this college for {percentage:0.00}% before publishing.");

            var rule = matchingGrades[0];
            if (schedule.PassingMarks is decimal passMark && (mark.MarksObtained >= passMark) != rule.IsPass)
                throw Conflict("GRADE_RULE_CONFLICT", $"The grade band and exam passing marks disagree for mark {mark.MarkId}. Review the grade or schedule settings.");

            var values = new
            {
                schedule.ScheduleId, mark.StudentId, mark.MaximumMarks, mark.MarksObtained,
                Percent = percentage, rule.GradeId, ResultStatus = rule.IsPass ? "PASS" : "FAIL",
                ActorId = actorId, ResultId = existing?.ResultId
            };
            if (existing is null)
            {
                await connection.ExecuteAsync(Command("""
                    INSERT INTO exam_results
                        (exam_schedule_id, student_id, maximum_marks, marks_obtained, percentage, grade_id,
                         result_status, published_at, published_by, created_by, updated_by)
                    VALUES
                        (@ScheduleId, @StudentId, @MaximumMarks, @MarksObtained, @Percent, @GradeId,
                         @ResultStatus, UTC_TIMESTAMP(), @ActorId, @ActorId, @ActorId)
                    """, values));
            }
            else
            {
                await connection.ExecuteAsync(Command("""
                    UPDATE exam_results SET percentage = @Percent, grade_id = @GradeId,
                        result_status = @ResultStatus, published_at = UTC_TIMESTAMP(), published_by = @ActorId,
                        updated_by = @ActorId, updated_at = UTC_TIMESTAMP()
                    WHERE result_id = @ResultId AND published_at IS NULL
                    """, values));
            }

            published++;
        }

        if (published > 0)
        {
            await connection.ExecuteAsync(Command("""
                INSERT INTO backend_contract_audit (college_id, resource, record_id, action, actor_id, correlation_id)
                VALUES (@CollegeId, 'results', @ExamId, 'RESULTS_PUBLISHED', @ActorId, @CorrelationId)
                """, new { CollegeId = collegeId, ExamId = examId, ActorId = actorId, CorrelationId = correlationId }));
        }

        await transaction.CommitAsync(ct);
        return new Outcome(published, students.Count, alreadyPublished);
    }

    private static ContractException Conflict(string code, string message) => new(409, code, message);
}
