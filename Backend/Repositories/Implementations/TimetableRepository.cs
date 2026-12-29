using BTech.CampusManagement;
using System.Data;
using System.Text.Json;
using Dapper;
using MySqlConnector;
using BTech.DTOs;
using BTech.DTOs.TimetableManagement;
using BTech.Repositories.Interfaces;

namespace BTech.Repositories.Implementations;

public sealed class TimetableRepository : ITimetableRepository
{
    private readonly IConfiguration _configuration;
    private readonly BTech.MultiTenancy.ITenantConnectionFactory _tenantConnections;
    private readonly ILogger<TimetableRepository> _logger;
    private readonly IHttpContextAccessor? _http;

    public TimetableRepository(
        IConfiguration configuration,
        BTech.MultiTenancy.ITenantConnectionFactory tenantConnections,
        ILogger<TimetableRepository> logger,
        IHttpContextAccessor? http = null)
    {
        _configuration = configuration;
        _tenantConnections = tenantConnections;
        _logger = logger;
        _http = http;
    }

    private MySqlConnection CreateConnection() => _tenantConnections.CreateConnection();

    private static CommandDefinition Cmd(string name, object? args = null)
        => new(name, args, commandType: CommandType.StoredProcedure);

    private static CommandDefinition Cmd(string name, object? args, MySqlTransaction transaction)
        => new(name, args, transaction: transaction, commandType: CommandType.StoredProcedure);

    private static string LockName(long timetableId) => $"cms_btech:timetable:{timetableId}";

    private static async Task<T> WithTimetableLockAsync<T>(MySqlConnection c, long timetableId, Func<MySqlTransaction, Task<T>> action)
    {
        await c.OpenAsync();
        var lockTaken = await c.ExecuteScalarAsync<int>(new CommandDefinition("SELECT GET_LOCK(@lock_name, 15);", new { lock_name = LockName(timetableId) }));
        if (lockTaken != 1) throw new InvalidOperationException("Timetable is currently being modified by another request. Please retry.");
        await using var tx = await c.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        try
        {
            // Share the existing database generation lock with multi-section batches.
            await c.ExecuteAsync(Cmd("sp_tt_generation_guard", null, tx));
            var result = await action(tx);
            await tx.CommitAsync();
            return result;
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
        finally
        {
            try { await c.ExecuteAsync(new CommandDefinition("SELECT RELEASE_LOCK(@lock_name);", new { lock_name = LockName(timetableId) })); }
            catch { }
        }
    }

    private static async Task WithTimetableLockAsync(MySqlConnection c, long timetableId, Func<MySqlTransaction, Task> action)
        => await WithTimetableLockAsync(c, timetableId, async tx => { await action(tx); return true; });

    private static string Json(object value) =>
        JsonSerializer.Serialize(value, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });

    private static long? NullableId(long? value) => value is > 0 ? value : null;

    public async Task<IReadOnlyList<PeriodConfigurationDto>> GetPeriodsAsync(long academicYearId)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<PeriodConfigurationDto>(Cmd("sp_tt_period_list", new { p_academic_year_id = academicYearId }));
        return rows.AsList();
    }

    public async Task<IReadOnlyList<PeriodConfigurationDto>> GenerateAutomaticPeriodsAsync(AutomaticPeriodSetupRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<PeriodConfigurationDto>(Cmd("sp_tt_period_generate_automatic", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_start_time = TimeSpan.Parse(r.StartTime),
            p_end_time = TimeSpan.Parse(r.EndTime),
            p_duration_minutes = r.PeriodDurationMinutes,
            p_working_days_json = Json(r.WorkingDays),
            p_breaks_json = JsonSerializer.Serialize(r.Breaks),
            p_actor_id = actorId
        }));
        return rows.AsList();
    }

    public async Task<long> CreatePeriodAsync(PeriodConfigurationRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        return await c.ExecuteScalarAsync<long>(Cmd("sp_tt_period_create", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_period_number = r.PeriodNumber,
            p_period_name = r.PeriodName,
            p_start_time = TimeSpan.Parse(r.StartTime),
            p_end_time = TimeSpan.Parse(r.EndTime),
            p_period_type = r.PeriodType,
            p_display_order = r.DisplayOrder,
            p_status = r.Active ? 1 : 0,
            p_actor_id = actorId
        }));
    }

    public async Task UpdatePeriodAsync(long id, PeriodConfigurationRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_period_update", new
        {
            p_period_id = id,
            p_academic_year_id = r.AcademicYearId,
            p_period_number = r.PeriodNumber,
            p_period_name = r.PeriodName,
            p_start_time = TimeSpan.Parse(r.StartTime),
            p_end_time = TimeSpan.Parse(r.EndTime),
            p_period_type = r.PeriodType,
            p_display_order = r.DisplayOrder,
            p_status = r.Active ? 1 : 0,
            p_actor_id = actorId
        }));
    }

    public async Task DeletePeriodAsync(long id, long? actorId)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_period_delete", new { p_period_id = id, p_actor_id = actorId }));
    }

    public async Task ReorderPeriodsAsync(PeriodReorderRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_period_reorder", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_period_ids_json = Json(r.PeriodIds),
            p_actor_id = actorId
        }));
    }

    public async Task<CalendarConfigurationDto> GetCalendarAsync(long academicYearId)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_calendar_get", new { p_academic_year_id = academicYearId }));
        var header = await multi.ReadSingleOrDefaultAsync<CalendarConfigurationDto>()
            ?? throw new KeyNotFoundException("Academic year not found.");
        header.WorkingDays = (await multi.ReadAsync<string>()).ToList();
        header.Holidays = (await multi.ReadAsync<CalendarExceptionDto>()).ToList();
        return header;
    }

    public async Task<CalendarConfigurationDto> SaveCalendarAsync(CalendarConfigurationRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_calendar_save", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_reviewed = r.Reviewed ? 1 : 0,
            p_working_days_json = Json(r.WorkingDays),
            p_holidays_json = JsonSerializer.Serialize(r.Holidays),
            p_actor_id = actorId
        }));
        return await GetCalendarAsync(r.AcademicYearId);
    }

    public async Task<IReadOnlyList<ClassroomDto>> GetClassroomsAsync(long? collegeId, bool activeOnly)
    {
        await using var c = CreateConnection();
        using var result = await c.QueryMultipleAsync(Cmd("sp_tt_classroom_list_eligible", new
        {
            p_college_id = NullableId(collegeId),
            p_active_only = activeOnly ? 1 : 0,
            p_campus_id = CampusWorkspaceScope.From(_http?.HttpContext)?.CampusId
        }));
        var rows = (await result.ReadAsync<ClassroomDto>()).AsList();
        var pairs = (await result.ReadAsync<TimetableRoomEligibilityDto>()).ToLookup(x => x.ClassroomId);
        foreach (var room in rows) room.EligiblePairs = pairs[room.ClassroomId].ToList();
        return rows;
    }

    public async Task<long> CreateClassroomAsync(ClassroomRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        return await c.ExecuteScalarAsync<long>(Cmd("sp_tt_classroom_create", new
        {
            p_college_id = r.CollegeId,
            p_classroom_code = r.ClassroomCode,
            p_classroom_name = r.ClassroomName,
            p_room_type = r.RoomType,
            p_capacity = r.Capacity,
            p_status = r.Active ? 1 : 0,
            p_actor_id = actorId
        }));
    }

    public async Task UpdateClassroomAsync(long id, ClassroomRequest r, long? actorId)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_classroom_update", new
        {
            p_classroom_id = id,
            p_college_id = r.CollegeId,
            p_classroom_code = r.ClassroomCode,
            p_classroom_name = r.ClassroomName,
            p_room_type = r.RoomType,
            p_capacity = r.Capacity,
            p_status = r.Active ? 1 : 0,
            p_actor_id = actorId
        }));
    }

    public async Task<IReadOnlyList<TimetableMasterDto>> ListTimetablesAsync(long? ay, long? course, long? branch, long? sem, long? section, string? status, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableMasterDto>(Cmd("sp_tt_timetable_list", new
        {
            p_academic_year_id = ay,
            p_course_id = course,
            p_branch_id = branch,
            p_semester_id = sem,
            p_section_id = section,
            p_status = status,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        return rows.AsList();
    }

    public async Task<TimetableDetailDto?> GetTimetableAsync(long id, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_timetable_detail", new
        {
            p_timetable_id = id,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        var master = await multi.ReadSingleOrDefaultAsync<TimetableMasterDto>();
        if (master is null) return null;
        var detail = new TimetableDetailDto
        {
            Timetable = master,
            Slots = (await multi.ReadAsync<TimetableSlotDto>()).ToList(),
            Requirements = (await multi.ReadAsync<TimetableRequirementDto>()).ToList(),
            Entries = (await multi.ReadAsync<TimetableEntryDto>()).ToList()
        };
        multi.Dispose();
        var planning = await c.QuerySingleOrDefaultAsync<string>(
            "SELECT planning FROM timetable_planning WHERE timetable_id=@id", new { id });
        if (planning is not null)
            detail.Planning = JsonSerializer.Deserialize<TimetablePlanningRequest>(planning, PlanningJsonOptions);
        return detail;
    }

    private static readonly JsonSerializerOptions PlanningJsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<long> CreateTimetableAsync(CreateAdvancedTimetableRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.OpenAsync();
        await using var tx = await c.BeginTransactionAsync();
        var id = await c.ExecuteScalarAsync<long>(Cmd("sp_tt_timetable_create", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_course_id = r.CourseId,
            p_branch_id = r.BranchId,
            p_semester_id = r.SemesterId,
            p_section_id = r.SectionId,
            p_timetable_name = r.TimetableName,
            p_effective_from = r.EffectiveFrom?.Date,
            p_effective_to = r.EffectiveTo?.Date,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }, tx));
        if (r.Planning is not null)
            await SavePlanningAsync(c, tx, id, r.Planning, actor, college, superAdmin);
        await tx.CommitAsync();
        return id;
    }

    public async Task UpdateTimetableAsync(long id, UpdateAdvancedTimetableRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, id, async tx =>
        {
            if (r.Planning is not null)
                await SavePlanningAsync(c, tx, id, r.Planning, actor, college, superAdmin);
            await c.ExecuteAsync(Cmd("sp_tt_timetable_update", new
            {
                p_timetable_id = id,
                p_timetable_name = r.TimetableName,
                p_effective_from = r.EffectiveFrom?.Date,
                p_effective_to = r.EffectiveTo?.Date,
                p_actor_id = actor,
                p_college_id = college,
                p_is_super_admin = superAdmin ? 1 : 0
            }, tx));
        });
    }

    private static async Task SavePlanningAsync(MySqlConnection c, MySqlTransaction tx, long id,
        TimetablePlanningRequest planning, long? actor, long? college, bool superAdmin)
    {
        var status = await c.QuerySingleOrDefaultAsync<string>("""
            SELECT t.status FROM timetables t JOIN sections s ON s.section_id=t.section_id
            WHERE t.timetable_id=@id AND (@superAdmin OR s.college_id=@college)
            FOR UPDATE
            """, new { id, college, superAdmin }, tx);
        if (status is null) throw new KeyNotFoundException("Timetable not found.");
        if (status is not ("DRAFT" or "GENERATED")) throw new ArgumentException("Only draft timetable settings can be changed.");

        var slots = planning.Periods.Where(period => period.PeriodType == "CLASS")
            .Select((period, index) => new { id, actor, number = index + 1, period.PeriodName, period.StartTime, period.EndTime })
            .ToList();
        var existing = (await c.QueryAsync<TimetableSlotDto>("""
            SELECT slot_number AS SlotNumber, slot_name AS SlotName, start_time AS StartTime, end_time AS EndTime
            FROM timetable_slots WHERE timetable_id=@id AND status=1 ORDER BY slot_number
            """, new { id }, tx)).AsList();
        var slotsMatch = existing.Count == slots.Count && existing.Zip(slots).All(pair =>
            pair.First.SlotNumber == pair.Second.number && pair.First.SlotName == pair.Second.PeriodName &&
            pair.First.StartTime == TimeSpan.Parse(pair.Second.StartTime) &&
            pair.First.EndTime == TimeSpan.Parse(pair.Second.EndTime));
        var hasEntries = await c.ExecuteScalarAsync<bool>(
            "SELECT EXISTS(SELECT 1 FROM timetable_entries WHERE timetable_id=@id AND status=1)", new { id }, tx);
        if (hasEntries)
        {
            if (!slotsMatch)
                throw new ArgumentException("Remove active timetable entries before changing teaching periods.");
            if (await c.ExecuteScalarAsync<bool>("""
                SELECT EXISTS(SELECT 1 FROM timetable_entries e WHERE e.timetable_id=@id AND e.status=1
                    AND NOT EXISTS (SELECT 1 FROM JSON_TABLE(@days, '$[*]'
                        COLUMNS (day_name VARCHAR(10) PATH '$')) d
                        WHERE d.day_name=UPPER(e.day_of_week)))
                """, new { id, days = JsonSerializer.Serialize(planning.Calendar.WorkingDays) }, tx))
                throw new ArgumentException("Remove entries on excluded working days before changing the calendar.");
        }
        if (!slotsMatch)
        {
            await c.ExecuteAsync("""
                UPDATE timetable_slots SET status=0,updated_by=@actor,updated_at=CURRENT_TIMESTAMP WHERE timetable_id=@id
                """, new { id, actor }, tx);
            await c.ExecuteAsync("""
                INSERT INTO timetable_slots (timetable_id,slot_number,slot_name,start_time,end_time,status,created_by,updated_by)
                VALUES (@id,@number,@PeriodName,@StartTime,@EndTime,1,@actor,@actor)
                ON DUPLICATE KEY UPDATE slot_name=@PeriodName,start_time=@StartTime,end_time=@EndTime,
                    status=1,updated_by=@actor,updated_at=CURRENT_TIMESTAMP
                """, slots, tx);
        }
        await c.ExecuteAsync("""
            INSERT INTO timetable_planning (timetable_id,planning) VALUES (@id,@json)
            ON DUPLICATE KEY UPDATE planning=@json
            """, new { id, json = JsonSerializer.Serialize(planning, PlanningJsonOptions) }, tx);
    }

    public async Task<IReadOnlyList<TimetableSlotDto>> SyncSlotsAsync(long id, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await WithTimetableLockAsync(c, id, async tx =>
        {
            var rows = await c.QueryAsync<TimetableSlotDto>(Cmd("sp_tt_slots_sync", new { p_timetable_id = id, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx));
            return (IReadOnlyList<TimetableSlotDto>)rows.AsList();
        });
    }

    public async Task<IReadOnlyList<TimetableRequirementDto>> GetRequirementsAsync(long id, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_requirements_get", new
        {
            p_timetable_id = id,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));

        var requirements = (await multi.ReadAsync<TimetableRequirementDto>()).ToList();
        var faculty = (await multi.ReadAsync<FacultyOptionRow>()).ToList();

        foreach (var requirement in requirements)
        {
            requirement.Faculty = faculty
                .Where(x => x.SubjectId == requirement.SubjectId)
                .Select(x => new FacultyOptionDto
                {
                    FacultyId = x.FacultyId,
                    FacultyCode = x.FacultyCode ?? string.Empty,
                    FacultyName = x.FacultyName ?? string.Empty,
                    AllocatedPeriodsPerWeek = x.AllocatedPeriodsPerWeek
                })
                .ToList();
        }

        return requirements;
    }

    public async Task<IReadOnlyList<TimetableRequirementDto>> SaveRequirementsAsync(long id, SaveTimetableRequirementsRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        // The stored procedure's JSON paths use the DTO property names verbatim.
        await WithTimetableLockAsync(c, id, tx => c.ExecuteAsync(Cmd("sp_tt_requirements_save", new { p_timetable_id = id, p_requirements_json = JsonSerializer.Serialize(r.Requirements), p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
        return await GetRequirementsAsync(id, college, superAdmin);
    }

    public async Task<TimetableStatusDto> GetStatusAsync(long id, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.QuerySingleOrDefaultAsync<TimetableStatusDto>(Cmd("sp_tt_status_get", new
        { p_timetable_id = id, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }))
            ?? throw new KeyNotFoundException("Timetable not found.");
    }

    public async Task<TimetableGenerationResultDto> RegenerateAsync(long id, GenerateTimetableRequest r, long? actor, long? college, bool superAdmin)
    {
        var status = await GetStatusAsync(id, college, superAdmin);
        if (string.Equals(status.Status, "PUBLISHED", StringComparison.OrdinalIgnoreCase))
        {
            var revision = await CreateRevisionAsync(id, new CreateTimetableRevisionRequest
            {
                ExpectedRevision = status.Revision,
                Reason = "Replacement timetable generated from published timetable."
            }, actor, college, superAdmin);
            r.ReplaceGenerated = true;
            return await GenerateAsync(revision.RevisionTimetableId, r, false, actor, college, superAdmin);
        }
        r.ReplaceGenerated = true;
        return await GenerateAsync(id, r, false, actor, college, superAdmin);
    }

    public async Task<IReadOnlyList<TimetableRoomAvailabilityDto>> GetRoomAvailabilityAsync(long id, long slotId, string day, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableRoomAvailabilityDto>(Cmd("sp_tt_room_availability", new
        { p_timetable_id = id, p_timetable_slot_id = slotId, p_day_of_week = day, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }));
        return rows.AsList();
    }

    public async Task<TimetableValidationDto> ValidateGlobalAsync(long id, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_validate_global", new
        { p_timetable_id = id, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }));
        var valid = await multi.ReadSingleOrDefaultAsync<ValidationFlag>();
        var result = new TimetableValidationDto { Valid = valid?.Valid == 1 };
        result.Conflicts = (await multi.ReadAsync<TimetableConflictDto>()).ToList();
        result.Unscheduled = (await multi.ReadAsync<TimetableUnscheduledDto>()).ToList();
        await multi.ReadAsync<WarningRow>();
        return result;
    }

    public async Task<GenerateTimetableBatchResultDto> GenerateBatchAsync(GenerateTimetableBatchRequest request, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.OpenAsync();
        var acquired = new List<long>();
        var result = new GenerateTimetableBatchResultDto();
        var blockingDiagnostics = new List<string>();
        // All named locks must be acquired before the global generation row lock.
        try
        {
            foreach (var item in request.Items.OrderBy(x => x.TimetableId))
            {
                var taken = await c.ExecuteScalarAsync<int>(new CommandDefinition("SELECT GET_LOCK(@lock_name, 15);", new { lock_name = LockName(item.TimetableId) }));
                if (taken != 1) throw new ArgumentException("A timetable is being modified. Retry after refreshing.");
                acquired.Add(item.TimetableId);
            }
            await using var tx = await c.BeginTransactionAsync(IsolationLevel.ReadCommitted);
            try
            {
                var payload = Json(request.Items);
                await c.ExecuteAsync(Cmd("sp_tt_generation_batch_prepare", new { p_items_json = payload, p_replace_generated = request.ReplaceGenerated ? 1 : 0, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx));
                // The existing procedure checks overlapping time ranges against other timetables,
                // including entries written earlier in this same transaction.
                foreach (var item in request.Items)
                {
                    using var multi = await c.QueryMultipleAsync(new CommandDefinition("sp_tt_generate", new { p_timetable_id = item.TimetableId, p_replace_generated = request.ReplaceGenerated ? 1 : 0, p_missing_only = request.ReplaceGenerated ? 0 : 1, p_classroom_ids_json = Json(request.ClassroomIds), p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, transaction: tx, commandTimeout: 180, commandType: CommandType.StoredProcedure));
                    var summary = await multi.ReadSingleAsync<GenerationSummary>();
                    var x = new TimetableGenerationResultDto { TimetableId = item.TimetableId, ScheduledCount = summary.ScheduledCount, AddedCount = summary.AddedCount, Unscheduled = (await multi.ReadAsync<TimetableUnscheduledDto>()).ToList(), Conflicts = (await multi.ReadAsync<TimetableConflictDto>()).ToList() };
                    if (x.Unscheduled.Count > 0 || x.Conflicts.Count > 0)
                        blockingDiagnostics.Add($"Timetable {item.TimetableId}: " + string.Join("; ", x.Unscheduled.Select(u => $"{u.SubjectName}: {u.ReasonCode}: {u.Message}").Concat(x.Conflicts.Select(q => q.Message))));
                    result.Results.Add(x);
                }
                if (blockingDiagnostics.Count > 0)
                    throw new ArgumentException("Generation cancelled for all selected sections. " + string.Join(" | ", blockingDiagnostics));
                using (var assertion = await c.QueryMultipleAsync(Cmd("sp_tt_generation_batch_assert", new { p_items_json = payload }, tx)))
                {
                    result.Conflicts = (await assertion.ReadAsync<TimetableBatchConflictDto>()).ToList();
                    result.ValidationErrors = (await assertion.ReadAsync<TimetableUnscheduledDto>()).ToList();
                }
                if (result.Conflicts.Count > 0 || result.ValidationErrors.Count > 0)
                {
                    var diagnostics = result.Conflicts.Select(x =>
                        $"{x.ConflictType}: timetable {x.LeftTimetableId}/entry {x.LeftEntryId} conflicts with timetable {x.RightTimetableId}/entry {x.RightEntryId} on {x.DayOfWeek} {x.PeriodStart:hh\\:mm}-{x.PeriodEnd:hh\\:mm}")
                        .Concat(result.ValidationErrors.Select(x => $"{x.SubjectName}: {x.ReasonCode}: {x.Message}"));
                    throw new ArgumentException("Generation cancelled; validation conflicts detected. " + string.Join(" | ", diagnostics));
                }
                await tx.CommitAsync();
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }
        finally
        {
            foreach (var id in acquired.AsEnumerable().Reverse())
            {
                try { await c.ExecuteAsync(new CommandDefinition("SELECT RELEASE_LOCK(@lock_name);", new { lock_name = LockName(id) })); }
                catch { }
            }
        }
        // Return committed summaries; the UI refreshes detail separately.
        return result;
    }

    public async Task<TimetableGenerationResultDto> GenerateAsync(long id, GenerateTimetableRequest r, bool missingOnly, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var result = await WithTimetableLockAsync(c, id, async tx =>
        {
            using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_generate", new { p_timetable_id = id, p_replace_generated = r.ReplaceGenerated ? 1 : 0, p_missing_only = missingOnly ? 1 : 0, p_classroom_ids_json = Json(r.ClassroomIds ?? new()), p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx));
            var summary = await multi.ReadSingleOrDefaultAsync<GenerationSummary>();
            var x = new TimetableGenerationResultDto { TimetableId = id, ScheduledCount = summary?.ScheduledCount ?? 0, AddedCount = summary?.AddedCount ?? 0, Unscheduled = (await multi.ReadAsync<TimetableUnscheduledDto>()).ToList(), Conflicts = (await multi.ReadAsync<TimetableConflictDto>()).ToList() };
            // Regeneration is transactional: keep the previous schedule if the replacement is incomplete.
            if (r.ReplaceGenerated && !missingOnly && x.Unscheduled.Count > 0)
                throw new ArgumentException("Regeneration cancelled; previous schedule retained. " +
                    string.Join("; ", x.Unscheduled.Select(u => $"{u.SubjectName}: {u.Message}")));
            return x;
        });
        result.Timetable = await GetTimetableAsync(id, college, superAdmin);
        return result;
    }

    public async Task<TimetableValidationDto> ValidateAsync(long id, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_validate", new
        {
            p_timetable_id = id,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        var valid = await multi.ReadSingleOrDefaultAsync<ValidationFlag>();
        var result = new TimetableValidationDto { Valid = valid?.Valid == 1 };
        result.Conflicts = (await multi.ReadAsync<TimetableConflictDto>()).ToList();
        result.Unscheduled = (await multi.ReadAsync<TimetableUnscheduledDto>()).ToList();
        await multi.ReadAsync<WarningRow>();
        return result;
    }

    public async Task<TimetableRevisionCreatedDto> CreateRevisionAsync(long id, CreateTimetableRevisionRequest request, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        // The stored procedure owns the transaction to keep all copied rows atomic.
        return await c.QuerySingleAsync<TimetableRevisionCreatedDto>(new CommandDefinition(
            "sp_tt_revision_create", new { p_timetable_id = id, p_expected_revision = request.ExpectedRevision, p_reason = request.Reason.Trim(), p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 },
            commandType: CommandType.StoredProcedure));
    }

    public async Task<PublishTimetableBatchResultDto> PublishBatchAsync(PublishTimetableBatchRequest request, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.OpenAsync();
        var payload = Json(request.Items.Select(x => new { timetableId = x.TimetableId, expectedRevision = x.ExpectedRevision }).ToList());
        // The stored procedure owns the transaction so all rows publish or none do.
        var result = await c.QuerySingleAsync<PublishTimetableBatchResultDto>(new CommandDefinition(
            "sp_tt_publish_batch", new { p_items_json = payload, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 },
            commandType: CommandType.StoredProcedure));
        result.TimetableIds = request.Items.Select(x => x.TimetableId).ToArray();
        return result;
    }

    public async Task PublishAsync(long id, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, id, tx => c.ExecuteAsync(Cmd("sp_tt_publish", new { p_timetable_id = id, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
        await c.ExecuteAsync(@"INSERT INTO faculty_module_notifications
            (college_id,faculty_id,module_key,title,message,target_route,entity_type,entity_id,created_by)
            SELECT DISTINCT sec.college_id,e.faculty_id,'timetable','Timetable published',
                   CONCAT('A timetable for ',COALESCE(s.subject_name,'your subject'),' has been published.'),
                   '/faculty-portal/timetable','timetable',t.timetable_id,@Actor
            FROM timetables t JOIN sections sec ON sec.section_id=t.section_id
            JOIN timetable_entries e ON e.timetable_id=t.timetable_id AND e.status=1
            LEFT JOIN subjects s ON s.subject_id=e.subject_id
            WHERE t.timetable_id=@TimetableId AND t.status='PUBLISHED'
              AND NOT EXISTS (SELECT 1 FROM faculty_module_notifications n
                              WHERE n.entity_type='timetable' AND n.entity_id=t.timetable_id
                                AND n.faculty_id=e.faculty_id AND n.created_at >= UTC_TIMESTAMP() - INTERVAL 30 SECOND);",
            new { TimetableId = id, Actor = actor });
    }

    public async Task DeleteDraftAsync(long id, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        try
        {
            await WithTimetableLockAsync(c, id, tx => c.ExecuteAsync(Cmd("sp_tt_draft_delete", new
            {
                p_timetable_id = id,
                p_college_id = college,
                p_is_super_admin = superAdmin ? 1 : 0
            }, tx)));
        }
        catch (MySqlException ex) when (ex.SqlState == "45004")
        {
            throw new KeyNotFoundException("Timetable not found.", ex);
        }
    }

    public async Task ReopenAsync(long id, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, id, tx => c.ExecuteAsync(Cmd("sp_tt_reopen", new { p_timetable_id = id, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
    }

    public async Task<IReadOnlyList<TimetableEntryDto>> AddEntryAsync(long id, ManualTimetableEntryRequest r, long? actor, long? college, bool superAdmin)
    {
        var slotIds = r.TimetableSlotIds?.Where(x => x > 0).Distinct().ToList() ?? new List<long>();
        if (r.TimetableSlotId > 0 && !slotIds.Contains(r.TimetableSlotId)) slotIds.Insert(0, r.TimetableSlotId);
        long? classroomId = r.ClassroomId > 0 ? r.ClassroomId : null;
        await using var c = CreateConnection();
        return await WithTimetableLockAsync(c, id, async tx =>
        {
            var rows = await c.QueryAsync<TimetableEntryDto>(Cmd("sp_tt_entry_add", new { p_timetable_id = id, p_slot_ids_json = Json(slotIds), p_day_of_week = r.DayOfWeek, p_subject_id = r.SubjectId, p_faculty_id = r.FacultyId, p_classroom_id = classroomId, p_entry_type = r.EntryType, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx));
            return (IReadOnlyList<TimetableEntryDto>)rows.AsList();
        });
    }

    public async Task UpdateEntryAsync(long timetableId, long entryId, ManualTimetableEntryRequest r, long? actor, long? college, bool superAdmin)
    {
        long slotId = r.TimetableSlotId;
        if (slotId <= 0 && r.TimetableSlotIds != null) slotId = r.TimetableSlotIds.FirstOrDefault(x => x > 0);
        if (slotId <= 0) throw new ArgumentException("A timetable slot is required.");
        long? classroomId = r.ClassroomId > 0 ? r.ClassroomId : null;
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, timetableId, tx => c.ExecuteAsync(Cmd("sp_tt_entry_update", new { p_timetable_id = timetableId, p_entry_id = entryId, p_slot_id = slotId, p_day_of_week = r.DayOfWeek, p_subject_id = r.SubjectId, p_faculty_id = r.FacultyId, p_classroom_id = classroomId, p_entry_type = r.EntryType, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
    }

    public async Task MoveEntryAsync(long timetableId, long entryId, MoveTimetableEntryRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, timetableId, tx => c.ExecuteAsync(Cmd("sp_tt_entry_move", new { p_timetable_id = timetableId, p_entry_id = entryId, p_slot_id = r.TimetableSlotId, p_day_of_week = r.DayOfWeek, p_classroom_id = r.ClassroomId, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
    }

    public async Task DeleteEntryAsync(long timetableId, long entryId, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await WithTimetableLockAsync(c, timetableId, tx => c.ExecuteAsync(Cmd("sp_tt_entry_delete", new { p_timetable_id = timetableId, p_entry_id = entryId, p_actor_id = actor, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 }, tx)));
    }

    public async Task<IReadOnlyList<TimetableEntryDto>> ListEntriesAsync(long? timetableId, long? facultyId, string? dayOfWeek, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableEntryDto>(Cmd("sp_tt_entry_list", new
        {
            p_timetable_id = timetableId,
            p_faculty_id = facultyId,
            p_day_of_week = string.IsNullOrWhiteSpace(dayOfWeek) ? null : dayOfWeek,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        return rows.AsList();
    }

    public async Task<IReadOnlyList<TimetableViewRowDto>> GetFacultyViewAsync(long id, long? ay, DateTime? date, long? college, bool superAdmin)
        => await ViewAsync("sp_tt_view_faculty", new { p_faculty_id = id, p_academic_year_id = ay, p_date = date?.Date, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 });

    public async Task<IReadOnlyList<TimetableViewRowDto>> GetStudentViewAsync(long id, long? ay, DateTime? date, long? college, bool superAdmin)
        => await ViewAsync("sp_tt_view_student", new { p_student_id = id, p_academic_year_id = ay, p_date = date?.Date, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 });

    public async Task<IReadOnlyList<TimetableViewRowDto>> GetMyStudentViewAsync(long userId, long collegeId, DateTime? date)
    {
        await using var connection = CreateConnection();
        var scope = new { userId, collegeId, date = date?.Date };
        var hasAssignment = await connection.QuerySingleOrDefaultAsync<int?>("""
            SELECT CASE WHEN EXISTS (
                SELECT 1
                FROM student_section_assignments a
                JOIN sections s ON s.section_id = a.section_id AND s.academic_year_id = a.academic_year_id
                  AND s.college_id = st.college_id AND s.status = 1 AND s.is_archived = 0 AND s.deleted_at IS NULL
                WHERE a.student_id = st.student_id AND a.status = 1
            ) THEN 1 ELSE 0 END
            FROM students st
            WHERE st.user_id = @userId AND st.college_id = @collegeId AND st.status = 1 AND st.deleted_at IS NULL
            """, scope);
        if (hasAssignment is null)
            throw new KeyNotFoundException("Your account is not linked to an active student record. Contact your college administrator.");
        if (hasAssignment == 0)
            throw new KeyNotFoundException("No active section is assigned to your student record. Contact your college administrator.");

        var rows = await connection.QueryAsync<TimetableViewRowDto>("""
            SELECT t.timetable_id AS TimetableId, e.timetable_entry_id AS TimetableEntryId,
                   t.academic_year_id AS AcademicYearId, ay.academic_year_name AS AcademicYearName,
                   t.course_id AS CourseId, c.course_name AS CourseName,
                   t.branch_id AS BranchId, b.branch_name AS BranchName,
                   t.semester_id AS SemesterId, sem.semester_name AS SemesterName,
                   s.section_id AS SectionId, s.capacity AS SectionCapacity,
                   s.section_code AS SectionCode, s.section_name AS SectionName,
                   e.subject_id AS SubjectId, su.subject_code AS SubjectCode, su.subject_name AS SubjectName,
                   e.faculty_id AS FacultyId, f.faculty_code AS FacultyCode, f.faculty_name AS FacultyName,
                   e.classroom_id AS ClassroomId, cr.classroom_code AS ClassroomCode, cr.classroom_name AS ClassroomName,
                   e.day_of_week AS DayOfWeek, ts.timetable_slot_id AS TimetableSlotId,
                   ts.slot_number AS SlotNumber, ts.slot_name AS SlotName,
                   ts.start_time AS StartTime, ts.end_time AS EndTime, e.entry_type AS EntryType
            FROM students st
            JOIN student_section_assignments a ON a.student_id = st.student_id AND a.status = 1
            JOIN sections s ON s.section_id = a.section_id AND s.academic_year_id = a.academic_year_id
              AND s.college_id = st.college_id AND s.status = 1 AND s.is_archived = 0 AND s.deleted_at IS NULL
            JOIN timetables t ON t.section_id = s.section_id AND t.academic_year_id = a.academic_year_id
              AND t.status = 'PUBLISHED' AND t.is_published = 1
            JOIN timetable_entries e ON e.timetable_id = t.timetable_id AND e.section_id = s.section_id AND e.status = 1
            JOIN timetable_slots ts ON ts.timetable_slot_id = e.timetable_slot_id AND ts.timetable_id = t.timetable_id AND ts.status = 1
            JOIN academicyears ay ON ay.academic_year_id = t.academic_year_id
              AND (ay.college_id = st.college_id OR ay.college_id IS NULL) AND ay.deleted_at IS NULL
            JOIN semesters sem ON sem.semester_id = t.semester_id
            JOIN subjects su ON su.subject_id = e.subject_id
            JOIN faculty f ON f.faculty_id = e.faculty_id
            LEFT JOIN courses c ON c.course_id = t.course_id
            LEFT JOIN branches b ON b.branch_id = t.branch_id
            LEFT JOIN classrooms cr ON cr.classroom_id = e.classroom_id
            WHERE st.user_id = @userId AND st.college_id = @collegeId AND st.status = 1 AND st.deleted_at IS NULL
              AND (UPPER(TRIM(COALESCE(su.elective_type,''))) <> 'ELECTIVE' OR EXISTS(
                  SELECT 1 FROM vw_elective_live_seats seat WHERE seat.college_id=st.college_id
                    AND seat.student_id=st.student_id AND seat.subject_id=e.subject_id
                    AND seat.academic_year_id=t.academic_year_id AND seat.semester_id=t.semester_id))
              AND (t.effective_from IS NULL OR t.effective_from <= COALESCE(@date, CURRENT_DATE))
              AND (t.effective_to IS NULL OR t.effective_to >= COALESCE(@date, CURRENT_DATE))
              AND (@date IS NULL OR e.day_of_week = ELT(WEEKDAY(@date) + 1,
                   'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'))
            ORDER BY FIELD(e.day_of_week, 'MONDAY', 'TUESDAY', 'WEDNESDAY',
                     'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'), ts.start_time, e.timetable_entry_id
            """, scope);
        return rows.AsList();
    }

    public async Task<IReadOnlyList<TimetableViewRowDto>> GetClassroomViewAsync(long id, long? ay, DateTime? date, long? college, bool superAdmin)
        => await ViewAsync("sp_tt_view_classroom", new { p_classroom_id = id, p_academic_year_id = ay, p_date = date?.Date, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 });

    public async Task<IReadOnlyList<TimetableViewRowDto>> GetSectionViewAsync(long id, long? ay, DateTime? date, long? college, bool superAdmin)
        => await ViewAsync("sp_tt_view_section", new { p_section_id = id, p_academic_year_id = ay, p_date = date?.Date, p_college_id = college, p_is_super_admin = superAdmin ? 1 : 0 });

    private async Task<IReadOnlyList<TimetableViewRowDto>> ViewAsync(string sp, object args)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableViewRowDto>(Cmd(sp, args));
        return rows.AsList();
    }

    public async Task<DateOccurrenceResponse> GetOccurrencesAsync(DateTime date, long? section, long? faculty, long? classroom, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        using var multi = await c.QueryMultipleAsync(Cmd("sp_tt_occurrences", new
        {
            p_date = date.Date,
            p_section_id = section,
            p_faculty_id = faculty,
            p_classroom_id = classroom,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        var header = await multi.ReadSingleOrDefaultAsync<OccurrenceHeader>()
            ?? new OccurrenceHeader { Date = date.Date, WorkingDay = 0 };
        return new DateOccurrenceResponse
        {
            Date = header.Date,
            WorkingDay = header.WorkingDay == 1,
            ExceptionType = header.ExceptionType,
            ExceptionDescription = header.ExceptionDescription,
            Classes = (await multi.ReadAsync<TimetableViewRowDto>()).ToList()
        };
    }

    public async Task<long> LegacyCreateAsync(TimetableCreateRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        return await c.ExecuteScalarAsync<long>(Cmd("sp_tt_legacy_create", new
        {
            p_academic_year_id = r.AcademicYearId,
            p_course_id = r.CourseId,
            p_branch_id = r.BranchId,
            p_semester_id = r.SemesterId,
            p_section_id = r.SectionId,
            p_subject_id = r.SubjectId,
            p_faculty_id = r.FacultyId,
            p_day_of_week = r.DayOfWeek,
            p_start_time = TimeSpan.Parse(r.StartTime),
            p_end_time = TimeSpan.Parse(r.EndTime),
            p_room_no = r.RoomNo,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
    }

    public async Task LegacyUpdateAsync(long id, TimetableUpdateRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_legacy_update", new
        {
            p_timetable_id = id,
            p_academic_year_id = r.AcademicYearId,
            p_course_id = r.CourseId,
            p_branch_id = r.BranchId,
            p_semester_id = r.SemesterId,
            p_section_id = r.SectionId,
            p_subject_id = r.SubjectId,
            p_faculty_id = r.FacultyId,
            p_day_of_week = r.DayOfWeek,
            p_start_time = TimeSpan.Parse(r.StartTime),
            p_end_time = TimeSpan.Parse(r.EndTime),
            p_room_no = r.RoomNo,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
    }

    public async Task<IReadOnlyList<TimetableViewRowDto>> LegacyListAsync(long? sem, long? branch, long? section, long? faculty, string? day, byte? published, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableViewRowDto>(Cmd("sp_tt_legacy_list", new
        {
            p_semester_id = sem,
            p_branch_id = branch,
            p_section_id = section,
            p_faculty_id = faculty,
            p_day_of_week = day,
            p_published = published,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        return rows.AsList();
    }

    public async Task<IReadOnlyList<TimetableEntryDto>> LegacyCreateEntryAsync(CreateTimetableEntryRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        var rows = await c.QueryAsync<TimetableEntryDto>(Cmd("sp_tt_legacy_entry_create", new
        {
            p_timetable_id = r.TimetableId,
            p_slot_id = r.TimetableSlotId,
            p_faculty_id = r.FacultyId,
            p_subject_id = r.SubjectId,
            p_section_id = r.SectionId,
            p_day_of_week = r.DayOfWeek,
            p_classroom = r.Classroom,
            p_entry_type = r.EntryType,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
        return rows.AsList();
    }

    public async Task LegacyUpdateEntryAsync(long entryId, CreateTimetableEntryRequest r, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_legacy_entry_update", new
        {
            p_entry_id = entryId,
            p_timetable_id = r.TimetableId,
            p_slot_id = r.TimetableSlotId,
            p_faculty_id = r.FacultyId,
            p_subject_id = r.SubjectId,
            p_section_id = r.SectionId,
            p_day_of_week = r.DayOfWeek,
            p_classroom = r.Classroom,
            p_entry_type = r.EntryType,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
    }

    public async Task LegacyDeleteEntryAsync(long entryId, long? actor, long? college, bool superAdmin)
    {
        await using var c = CreateConnection();
        await c.ExecuteAsync(Cmd("sp_tt_legacy_entry_delete", new
        {
            p_entry_id = entryId,
            p_actor_id = actor,
            p_college_id = college,
            p_is_super_admin = superAdmin ? 1 : 0
        }));
    }

    private sealed class FacultyOptionRow
    {
        public long SubjectId { get; set; }
        public long FacultyId { get; set; }
        public string? FacultyCode { get; set; }
        public string? FacultyName { get; set; }
        public int AllocatedPeriodsPerWeek { get; set; }
    }

    private sealed class GenerationSummary { public long TimetableId { get; set; } public int ScheduledCount { get; set; } public int AddedCount { get; set; } }
    private sealed class ValidationFlag { public int Valid { get; set; } }
    private sealed class WarningRow { public string? Warning { get; set; } }
    private sealed class OccurrenceHeader { public DateTime Date { get; set; } public int WorkingDay { get; set; } public string? ExceptionType { get; set; } public string? ExceptionDescription { get; set; } }
}
