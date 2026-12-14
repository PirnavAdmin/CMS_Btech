using System.Globalization;
using System.Text.Json;
using BTech.DTOs.TimetableManagement;
using BTech.Services;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;

namespace BTech.Controllers.V1;

[ApiController]
[Authorize]
[Route("api/v1/timetable-management/views/me/breaks")]
public sealed class StudentTimetableBreaksController(IConfiguration configuration) : ControllerBase
{
    private static readonly JsonSerializerOptions PlanningJsonOptions = new(JsonSerializerDefaults.Web);

    [HttpGet]
    public Task<IActionResult> Get([FromQuery] DateOnly? startDate, CancellationToken cancellationToken)
        => GetWeek(startDate, includeTeachingPeriods: false, cancellationToken);

    [HttpGet("/api/v1/timetable-management/views/me/periods")]
    public Task<IActionResult> GetPeriods([FromQuery] DateOnly? startDate, CancellationToken cancellationToken)
        => GetWeek(startDate, includeTeachingPeriods: true, cancellationToken);

    private async Task<IActionResult> GetWeek(DateOnly? startDate, bool includeTeachingPeriods,
        CancellationToken cancellationToken)
    {
        if (!CollegeDataScope.HasRole(HttpContext, "STUDENT"))
            return Forbid();

        if (startDate is not { } firstDay || firstDay.Year < 1000 || firstDay > DateOnly.MaxValue.AddDays(-6))
            return BadRequest(new { success = false, message = "Enter a valid week start date." });

        long collegeId;
        long userId;
        try
        {
            collegeId = CollegeDataScope.Resolve(HttpContext, required: true)!.Value;
            userId = CollegeDataScope.Actor(HttpContext);
        }
        catch (ContractException ex)
        {
            return StatusCode(ex.StatusCode, new { success = false, message = ex.Message, code = ex.Code });
        }

        var first = firstDay.ToDateTime(TimeOnly.MinValue);
        var last = first.AddDays(6);
        await using var connection = new MySqlConnection(HttpContext.RequestServices.GetRequiredService<BTech.MultiTenancy.ITenantConnectionFactory>().GetConnectionString());
        var timetables = (await connection.QueryAsync<PublishedTimetable>(new CommandDefinition("""
            SELECT t.timetable_id AS TimetableId, t.effective_from AS EffectiveFrom,
                   t.effective_to AS EffectiveTo, t.published_at AS PublishedAt, p.planning AS Planning
            FROM students st
            JOIN student_section_assignments a ON a.student_id = st.student_id
                AND a.status = 1 AND a.removed_at IS NULL
            JOIN sections s ON s.section_id = a.section_id AND s.academic_year_id = a.academic_year_id
                AND s.college_id = st.college_id AND s.status = 1 AND s.is_archived = 0 AND s.deleted_at IS NULL
            JOIN timetables t ON t.section_id = s.section_id AND t.academic_year_id = a.academic_year_id
                AND t.status = 'PUBLISHED' AND t.is_published = 1
            JOIN academicyears ay ON ay.academic_year_id = t.academic_year_id
                AND (ay.college_id = st.college_id OR ay.college_id IS NULL) AND ay.deleted_at IS NULL
            LEFT JOIN timetable_planning p ON p.timetable_id = t.timetable_id
            WHERE st.user_id = @userId AND st.college_id = @collegeId AND st.status = 1 AND st.deleted_at IS NULL
                AND (t.effective_from IS NULL OR t.effective_from <= @last)
                AND (t.effective_to IS NULL OR t.effective_to >= @first)
            """, new { userId, collegeId, first, last }, cancellationToken: cancellationToken))).AsList();

        var legacyIds = timetables.Where(row => row.Planning is null).Select(row => row.TimetableId).ToArray();
        var legacy = legacyIds.Length == 0 ? [] : (await connection.QueryAsync<LegacySlot>(new CommandDefinition("""
            SELECT DISTINCT ts.timetable_id AS TimetableId, e.day_of_week AS DayOfWeek, ts.slot_name AS SlotName,
                   ts.start_time AS StartTime, ts.end_time AS EndTime
            FROM timetable_slots ts
            JOIN timetable_entries e ON e.timetable_id = ts.timetable_id AND e.status = 1
            WHERE ts.timetable_id IN @legacyIds AND ts.status = 1
            """, new { legacyIds }, cancellationToken: cancellationToken))).AsList();
        var legacyLookup = legacy.ToLookup(row => row.TimetableId);
        var ordered = timetables.OrderByDescending(row => row.PublishedAt)
            .ThenByDescending(row => row.TimetableId).ToArray();
        var plans = ordered.Where(row => row.Planning is not null).ToDictionary(row => row.TimetableId,
            row => JsonSerializer.Deserialize<TimetablePlanningRequest>(row.Planning!, PlanningJsonOptions));
        var week = new List<PublishedDay>(7);
        for (var offset = 0; offset < 7; offset++)
        {
            var date = first.AddDays(offset);
            var timetable = ordered.FirstOrDefault(row =>
                (row.EffectiveFrom is null || date >= row.EffectiveFrom.Value.Date) &&
                (row.EffectiveTo is null || date <= row.EffectiveTo.Value.Date));
            if (timetable is null) continue;

            var day = DateOnly.FromDateTime(date);
            var weekday = date.DayOfWeek.ToString();
            var plan = plans.GetValueOrDefault(timetable.TimetableId);
            var slots = plan is not null
                ? PlannedPeriods(date, plan)
                : legacyLookup[timetable.TimetableId]
                    .Where(slot => string.Equals(slot.DayOfWeek, weekday, StringComparison.OrdinalIgnoreCase))
                    .Select(slot => new Period(slot.SlotName, LegacyType(slot.SlotName),
                        slot.StartTime.ToString(@"hh\:mm", CultureInfo.InvariantCulture),
                        slot.EndTime.ToString(@"hh\:mm", CultureInfo.InvariantCulture)));
            week.Add(new PublishedDay(day, timetable.TimetableId, slots.Distinct()
                .OrderBy(period => period.StartTime).ToArray()));
        }

        Response.Headers.CacheControl = "no-store";
        if (includeTeachingPeriods)
            return Ok(new { success = true, data = week });

        var breaks = week.SelectMany(day => day.Periods
            .Where(period => period.EntryType != "CLASS")
            .Select(period => new { day.Date, period.SlotName, period.EntryType, period.StartTime, period.EndTime }));
        return Ok(new { success = true, data = breaks });
    }

    private static IEnumerable<Period> PlannedPeriods(DateTime date, TimetablePlanningRequest planning)
    {
        if (!planning.Calendar.WorkingDays.Contains(date.DayOfWeek.ToString(), StringComparer.OrdinalIgnoreCase) ||
            planning.Calendar.Holidays.Any(day => day.Date.Date == date))
            yield break;

        foreach (var period in planning.Periods.Where(p => p.Active))
        {
            var type = period.PeriodType;
            var label = string.IsNullOrWhiteSpace(period.PeriodName) ? type switch
            {
                "LUNCH" => "Lunch",
                "BREAK" => "Break",
                _ => "Class"
            } : period.PeriodName.Trim();
            yield return new Period(label, type, period.StartTime, period.EndTime);
        }
    }

    private static string LegacyType(string name) => name.Trim().ToUpperInvariant() switch
    {
        "BREAK" or "SHORT BREAK" or "RECESS" or "INTERVAL" => "BREAK",
        "LUNCH" or "LUNCH BREAK" => "LUNCH",
        _ => "CLASS"
    };

    private sealed record Period(string SlotName, string EntryType, string StartTime, string EndTime);
    private sealed record PublishedDay(DateOnly Date, long TimetableId, Period[] Periods);

    private sealed class PublishedTimetable
    {
        public long TimetableId { get; set; }
        public DateTime? EffectiveFrom { get; set; }
        public DateTime? EffectiveTo { get; set; }
        public DateTime? PublishedAt { get; set; }
        public string? Planning { get; set; }
    }

    private sealed class LegacySlot
    {
        public long TimetableId { get; set; }
        public string DayOfWeek { get; set; } = "";
        public string SlotName { get; set; } = "";
        public TimeSpan StartTime { get; set; }
        public TimeSpan EndTime { get; set; }
    }
}
