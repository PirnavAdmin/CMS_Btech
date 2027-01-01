using System.Text.Json;
using BTech.DTOs.Hostel;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations.Hostel;

public sealed partial class HostelRepository
{
    // -------------------------------------------------------------------------
    // 7. MESS & REBATES
    // -------------------------------------------------------------------------

    public Task<HostelMessSummaryDto> GetMessSummaryAsync(HostelScope scope, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            return await db.QuerySingleAsync<HostelMessSummaryDto>(new CommandDefinition("""
                SELECT
                    (SELECT COUNT(*) FROM hostel_residents WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out') AS TotalMembers,
                    (SELECT COUNT(*) FROM hostel_residents WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out' AND mess_plan='Veg') AS VegCount,
                    (SELECT COUNT(*) FROM hostel_residents WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out' AND mess_plan='Non-Veg') AS NonVegCount,
                    (SELECT COUNT(*) FROM hostel_residents WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out' AND mess_plan='Veg + Egg') AS VegEggCount,
                    (SELECT COUNT(*) FROM hostel_mess_rebates WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Pending') AS PendingRebates
                """, new { scope.CollegeId }, cancellationToken: ct));
        }, ct);

    public Task<IReadOnlyList<HostelMessMenuDayDto>> GetMessMenuAsync(HostelScope scope, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var rows = (await db.QueryAsync<HostelMessMenuDayDto>(new CommandDefinition("""
                SELECT day_of_week AS Day, day_order AS DayOrder, breakfast AS Breakfast,
                       lunch AS Lunch, snacks AS Snacks, dinner AS Dinner
                FROM hostel_mess_menu
                WHERE college_id=@CollegeId
                ORDER BY day_order
                """, new { scope.CollegeId }, cancellationToken: ct))).AsList();

            if (rows.Count == 7) return (IReadOnlyList<HostelMessMenuDayDto>)rows;

            var byDay = rows.ToDictionary(r => r.Day, StringComparer.OrdinalIgnoreCase);
            return DayOrders.OrderBy(kv => kv.Value).Select(kv =>
                byDay.TryGetValue(kv.Key, out var existing)
                    ? existing
                    : new HostelMessMenuDayDto { Day = kv.Key, DayOrder = kv.Value }).ToList();
        }, ct);

    public Task<HostelMessMenuDayDto> UpdateMessMenuDayAsync(HostelScope scope, string dayOfWeek, SaveMessMenuDayRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var canonicalDay = DayOrders.Keys.FirstOrDefault(d => string.Equals(d, dayOfWeek?.Trim(), StringComparison.OrdinalIgnoreCase))
                ?? throw new ContractException(400, "HOSTEL_INVALID_DAY", "Day must be Monday through Sunday.");
            var order = DayOrders[canonicalDay];

            var existing = await db.QuerySingleOrDefaultAsync<HostelMessMenuDayDto>(new CommandDefinition(
                "SELECT day_of_week AS Day, day_order AS DayOrder, breakfast AS Breakfast, lunch AS Lunch, snacks AS Snacks, dinner AS Dinner FROM hostel_mess_menu WHERE college_id=@CollegeId AND day_of_week=@Day FOR UPDATE",
                new { scope.CollegeId, Day = canonicalDay }, tx, cancellationToken: ct));

            var breakfast = req.Breakfast is not null ? req.Breakfast.Trim() : (existing?.Breakfast ?? string.Empty);
            var lunch = req.Lunch is not null ? req.Lunch.Trim() : (existing?.Lunch ?? string.Empty);
            var snacks = req.Snacks is not null ? req.Snacks.Trim() : (existing?.Snacks ?? string.Empty);
            var dinner = req.Dinner is not null ? req.Dinner.Trim() : (existing?.Dinner ?? string.Empty);

            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO hostel_mess_menu (college_id, day_of_week, day_order, breakfast, lunch, snacks, dinner, updated_by)
                VALUES (@CollegeId, @Day, @Order, @Breakfast, @Lunch, @Snacks, @Dinner, @ActorId)
                ON DUPLICATE KEY UPDATE
                    breakfast=VALUES(breakfast),
                    lunch=VALUES(lunch),
                    snacks=VALUES(snacks),
                    dinner=VALUES(dinner),
                    updated_by=VALUES(updated_by)
                """, new
            {
                scope.CollegeId,
                Day = canonicalDay,
                Order = order,
                Breakfast = breakfast,
                Lunch = lunch,
                Snacks = snacks,
                Dinner = dinner,
                scope.ActorId
            }, tx, cancellationToken: ct));

            return new HostelMessMenuDayDto
            {
                Day = canonicalDay,
                DayOrder = order,
                Breakfast = breakfast,
                Lunch = lunch,
                Snacks = snacks,
                Dinner = dinner
            };
        }, ct);

    public Task<HostelPageResult<HostelMessRebateDto>> ListMessRebatesAsync(HostelScope scope, string? status, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                Status = Clean(status),
                BlockId = blockId,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_mess_rebates r
                JOIN hostel_residents res ON res.resident_id=r.resident_id
                JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL
                WHERE r.college_id=@CollegeId AND r.deleted_at IS NULL
                  AND (@Status IS NULL OR r.status=@Status)
                  AND (@BlockId IS NULL OR r.block_id=@BlockId)
                  AND (@Search IS NULL OR r.rebate_code LIKE CONCAT('%',@Search,'%')
                       OR res.student_name LIKE CONCAT('%',@Search,'%')
                       OR res.roll_no LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));
            var items = (await db.QueryAsync<HostelMessRebateDto>(new CommandDefinition($"""
                SELECT r.rebate_id AS RebateId, r.rebate_code AS RebateCode, r.resident_id AS ResidentId,
                       res.student_name AS StudentName, res.roll_no AS RollNo, r.block_id AS BlockId,
                       b.block_name AS BlockName, r.from_date AS FromDate, r.to_date AS ToDate,
                       r.days AS Days, r.amount AS Amount, r.reason AS Reason,
                       r.status AS Status, r.decision_notes AS DecisionNotes
                {whereSql}
                ORDER BY FIELD(r.status,'Pending','Approved','Rejected'), r.rebate_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelPageResult<HostelMessRebateDto> { Items = items, TotalCount = total, Page = p, PageSize = ps };
        }, ct);

    public Task<HostelMessRebateDto> CreateMessRebateAsync(HostelScope scope, CreateMessRebateRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            if (req.ToDate.Date < req.FromDate.Date)
                throw new ContractException(400, "HOSTEL_INVALID_DATES", "ToDate cannot be earlier than FromDate.");

            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long BlockId)>(new CommandDefinition(
                "SELECT resident_id, block_id FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { req.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));
            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Resident not found.");

            var days = (int)(req.ToDate.Date - req.FromDate.Date).TotalDays + 1;
            var code = await NextCodeAsync(db, tx, "hostel_mess_rebates", "rebate_code", "REB", scope.CollegeId, ct);

            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_mess_rebates
                    (college_id, rebate_code, resident_id, block_id, from_date, to_date, days, amount, reason, status, created_by)
                VALUES
                    (@CollegeId, @Code, @ResidentId, @BlockId, @FromDate, @ToDate, @Days, @Amount, @Reason, 'Pending', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                Code = code,
                req.ResidentId,
                res.BlockId,
                FromDate = req.FromDate.Date,
                ToDate = req.ToDate.Date,
                Days = days,
                req.Amount,
                Reason = req.Reason.Trim(),
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetMessRebateInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelMessRebateDto> DecideMessRebateAsync(HostelScope scope, long rebateId, string decision, RebateDecisionRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var normalized = RequireInSet(decision, ["Approved", "Rejected"], "Decision");
            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_mess_rebates WHERE rebate_id=@RebateId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { RebateId = rebateId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_REBATE_NOT_FOUND", "Mess rebate claim not found.");
            if (status != "Pending")
                throw new ContractException(409, "HOSTEL_REBATE_PROCESSED", $"Mess rebate is already '{status}'.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_mess_rebates
                SET status=@Decision, decision_notes=@Notes, decided_by=@ActorId, decided_at=UTC_TIMESTAMP(), updated_by=@ActorId
                WHERE rebate_id=@RebateId AND college_id=@CollegeId
                """, new { Decision = normalized, Notes = Clean(req.Notes), scope.ActorId, RebateId = rebateId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetMessRebateInternalAsync(db, tx, scope.CollegeId, rebateId, ct);
        }, ct);

    private static async Task<HostelMessRebateDto> GetMessRebateInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long rebateId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelMessRebateDto>(new CommandDefinition("""
            SELECT r.rebate_id AS RebateId, r.rebate_code AS RebateCode, r.resident_id AS ResidentId,
                   res.student_name AS StudentName, res.roll_no AS RollNo, r.block_id AS BlockId,
                   b.block_name AS BlockName, r.from_date AS FromDate, r.to_date AS ToDate,
                   r.days AS Days, r.amount AS Amount, r.reason AS Reason,
                   r.status AS Status, r.decision_notes AS DecisionNotes
            FROM hostel_mess_rebates r
            JOIN hostel_residents res ON res.resident_id=r.resident_id
            JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL
            WHERE r.rebate_id=@RebateId AND r.college_id=@CollegeId AND r.deleted_at IS NULL
            """, new { RebateId = rebateId, CollegeId = collegeId }, tx, cancellationToken: ct));
        return row ?? throw new ContractException(404, "HOSTEL_REBATE_NOT_FOUND", "Mess rebate claim not found.");
    }

    // -------------------------------------------------------------------------
    // COMPLAINTS & MAINTENANCE
    // -------------------------------------------------------------------------

    public Task<HostelComplaintListResult> ListComplaintsAsync(HostelScope scope, string? status, string? priority, string? category, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Status = Clean(status),
                Priority = Clean(priority),
                Category = Clean(category),
                BlockId = blockId,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_complaints c
                JOIN hostel_blocks b ON b.block_id=c.block_id AND b.deleted_at IS NULL
                WHERE c.college_id=@CollegeId AND c.deleted_at IS NULL
                  AND (@CampusId IS NULL OR c.campus_id=@CampusId OR c.campus_id IS NULL)
                  AND (@Status IS NULL OR c.status=@Status)
                  AND (@Priority IS NULL OR c.priority=@Priority)
                  AND (@Category IS NULL OR c.category=@Category)
                  AND (@BlockId IS NULL OR c.block_id=@BlockId)
                  AND (@Search IS NULL OR c.ticket_code LIKE CONCAT('%',@Search,'%')
                       OR c.title LIKE CONCAT('%',@Search,'%')
                       OR c.room_number LIKE CONCAT('%',@Search,'%')
                       OR c.reported_by_name LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));
            var openCount = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM hostel_complaints WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Resolved'",
                new { scope.CollegeId }, cancellationToken: ct));

            var items = (await db.QueryAsync<HostelComplaintDto>(new CommandDefinition($"""
                SELECT c.complaint_id AS ComplaintId, c.ticket_code AS TicketCode, c.resident_id AS ResidentId,
                       c.reported_by_name AS StudentName, c.block_id AS BlockId, b.block_name AS BlockName,
                       c.room_number AS RoomNo, c.category AS Category, c.priority AS Priority,
                       c.title AS Title, c.description AS Description, c.raised_on AS RaisedOn,
                       c.assigned_to AS AssignedTo, c.status AS Status, c.resolution AS Resolution,
                       c.resolved_at AS ResolvedAt
                {whereSql}
                ORDER BY CASE WHEN c.status='Resolved' THEN 1 ELSE 0 END,
                         FIELD(c.priority,'Urgent','High','Normal','Low'), c.complaint_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelComplaintListResult { Items = items, TotalCount = total, Page = p, PageSize = ps, OpenCount = openCount };
        }, ct);

    public Task<HostelComplaintDto> GetComplaintAsync(HostelScope scope, long complaintId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetComplaintInternalAsync(db, null, scope.CollegeId, complaintId, ct), ct);

    public Task<HostelComplaintDto> CreateComplaintAsync(HostelScope scope, SaveHostelComplaintRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var block = await db.QuerySingleOrDefaultAsync<(long BlockId, long? CampusId)>(new CommandDefinition(
                "SELECT block_id, campus_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { req.BlockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (block.BlockId == 0)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Selected hostel block not found.");

            var priority = RequireInSet(req.Priority, ValidComplaintPriorities, "Priority");
            var code = await NextCodeAsync(db, tx, "hostel_complaints", "ticket_code", "CMP", scope.CollegeId, ct);

            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_complaints
                    (college_id, campus_id, ticket_code, resident_id, reported_by_name, block_id,
                     room_number, category, priority, title, description, raised_on, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @ResidentId, @StudentName, @BlockId,
                     @RoomNo, @Category, @Priority, @Title, @Description, CURDATE(), 'Open', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = block.CampusId ?? scope.CampusId,
                Code = code,
                req.ResidentId,
                StudentName = req.StudentName.Trim(),
                req.BlockId,
                RoomNo = req.RoomNo.Trim().ToUpperInvariant(),
                Category = req.Category.Trim(),
                Priority = priority,
                Title = req.Title.Trim(),
                Description = Clean(req.Description),
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetComplaintInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelComplaintDto> UpdateComplaintAsync(HostelScope scope, long complaintId, SaveHostelComplaintRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var priority = RequireInSet(req.Priority, ValidComplaintPriorities, "Priority");
            var blockExists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT block_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { req.BlockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (!blockExists.HasValue)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Selected hostel block not found.");

            var rows = await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_complaints
                SET resident_id=@ResidentId, reported_by_name=@StudentName, block_id=@BlockId,
                    room_number=@RoomNo, category=@Category, priority=@Priority,
                    title=@Title, description=@Description, updated_by=@ActorId
                WHERE complaint_id=@ComplaintId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new
            {
                ComplaintId = complaintId,
                scope.CollegeId,
                req.ResidentId,
                StudentName = req.StudentName.Trim(),
                req.BlockId,
                RoomNo = req.RoomNo.Trim().ToUpperInvariant(),
                Category = req.Category.Trim(),
                Priority = priority,
                Title = req.Title.Trim(),
                Description = Clean(req.Description),
                scope.ActorId
            }, tx, cancellationToken: ct));

            if (rows == 0)
                throw new ContractException(404, "HOSTEL_COMPLAINT_NOT_FOUND", "Complaint ticket not found.");

            return await GetComplaintInternalAsync(db, tx, scope.CollegeId, complaintId, ct);
        }, ct);

    public Task<HostelComplaintDto> AssignComplaintAsync(HostelScope scope, long complaintId, AssignHostelComplaintRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var targetStatus = string.IsNullOrWhiteSpace(req.Status)
                ? "In Progress"
                : RequireInSet(req.Status, ["Assigned", "In Progress"], "Status");

            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_complaints WHERE complaint_id=@ComplaintId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { ComplaintId = complaintId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_COMPLAINT_NOT_FOUND", "Complaint ticket not found.");
            if (status == "Resolved")
                throw new ContractException(409, "HOSTEL_COMPLAINT_RESOLVED", "Cannot reassign an already resolved complaint.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_complaints SET assigned_to=@AssignedTo, status=@Status, updated_by=@ActorId
                WHERE complaint_id=@ComplaintId AND college_id=@CollegeId
                """, new { AssignedTo = req.AssignedTo.Trim(), Status = targetStatus, scope.ActorId, ComplaintId = complaintId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetComplaintInternalAsync(db, tx, scope.CollegeId, complaintId, ct);
        }, ct);

    public Task<HostelComplaintDto> ResolveComplaintAsync(HostelScope scope, long complaintId, ResolveHostelComplaintRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_complaints WHERE complaint_id=@ComplaintId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { ComplaintId = complaintId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_COMPLAINT_NOT_FOUND", "Complaint ticket not found.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_complaints
                SET status='Resolved', resolution=@Resolution, resolved_at=UTC_TIMESTAMP(), updated_by=@ActorId
                WHERE complaint_id=@ComplaintId AND college_id=@CollegeId
                """, new { Resolution = req.Resolution.Trim(), scope.ActorId, ComplaintId = complaintId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetComplaintInternalAsync(db, tx, scope.CollegeId, complaintId, ct);
        }, ct);

    public Task DeleteComplaintAsync(HostelScope scope, long complaintId, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var rows = await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_complaints SET deleted_at=UTC_TIMESTAMP(), updated_by=@ActorId WHERE complaint_id=@ComplaintId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { ComplaintId = complaintId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            if (rows == 0)
                throw new ContractException(404, "HOSTEL_COMPLAINT_NOT_FOUND", "Complaint ticket not found.");
            return true;
        }, ct);

    private static async Task<HostelComplaintDto> GetComplaintInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long complaintId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelComplaintDto>(new CommandDefinition("""
            SELECT c.complaint_id AS ComplaintId, c.ticket_code AS TicketCode, c.resident_id AS ResidentId,
                   c.reported_by_name AS StudentName, c.block_id AS BlockId, b.block_name AS BlockName,
                   c.room_number AS RoomNo, c.category AS Category, c.priority AS Priority,
                   c.title AS Title, c.description AS Description, c.raised_on AS RaisedOn,
                   c.assigned_to AS AssignedTo, c.status AS Status, c.resolution AS Resolution,
                   c.resolved_at AS ResolvedAt
            FROM hostel_complaints c
            JOIN hostel_blocks b ON b.block_id=c.block_id AND b.deleted_at IS NULL
            WHERE c.complaint_id=@ComplaintId AND c.college_id=@CollegeId AND c.deleted_at IS NULL
            """, new { ComplaintId = complaintId, CollegeId = collegeId }, tx, cancellationToken: ct));
        return row ?? throw new ContractException(404, "HOSTEL_COMPLAINT_NOT_FOUND", "Complaint ticket not found.");
    }

    // -------------------------------------------------------------------------
    // 8. HOSTEL & MESS FEES + RECEIPTS
    // -------------------------------------------------------------------------

    public Task<HostelFeeListResult> ListFeesAsync(HostelScope scope, string? status, long? blockId, string? semester, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Status = Clean(status),
                BlockId = blockId,
                Semester = Clean(semester),
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_fee_ledgers f
                JOIN hostel_residents res ON res.resident_id=f.resident_id
                JOIN hostel_blocks b ON b.block_id=f.block_id AND b.deleted_at IS NULL
                WHERE f.college_id=@CollegeId AND f.deleted_at IS NULL
                  AND (@CampusId IS NULL OR f.campus_id=@CampusId OR f.campus_id IS NULL)
                  AND (@Status IS NULL OR f.status=@Status)
                  AND (@BlockId IS NULL OR f.block_id=@BlockId)
                  AND (@Semester IS NULL OR f.semester_label=@Semester)
                  AND (@Search IS NULL OR f.ledger_code LIKE CONCAT('%',@Search,'%')
                       OR res.student_name LIKE CONCAT('%',@Search,'%')
                       OR res.roll_no LIKE CONCAT('%',@Search,'%')
                       OR f.room_number LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var summary = await db.QuerySingleAsync<(decimal Billed, decimal Paid, decimal Due, int Overdue)>(new CommandDefinition("""
                SELECT
                    COALESCE(SUM(total_amount), 0),
                    COALESCE(SUM(paid_amount), 0),
                    COALESCE(SUM(balance_amount), 0),
                    COALESCE(SUM(CASE WHEN status='Overdue' THEN 1 ELSE 0 END), 0)
                FROM hostel_fee_ledgers
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                """, new { scope.CollegeId }, cancellationToken: ct));

            var rows = (await db.QueryAsync<FeeLedgerRow>(new CommandDefinition($"""
                SELECT f.fee_ledger_id AS FeeLedgerId, f.ledger_code AS LedgerCode, f.resident_id AS ResidentId,
                       f.student_id AS StudentId, res.student_name AS StudentName, res.roll_no AS RollNo,
                       f.block_id AS BlockId, b.block_name AS BlockName, f.room_number AS RoomNo,
                       f.semester_label AS Semester, f.academic_year_id AS AcademicYearId,
                       f.hostel_rent AS HostelRent, f.mess_fee AS MessFee, f.total_amount AS Total,
                       f.paid_amount AS Paid, f.balance_amount AS Balance, f.due_date AS DueDate, f.status AS Status
                {whereSql}
                ORDER BY FIELD(f.status,'Overdue','Partial','Paid'), f.fee_ledger_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            var items = await AttachReceiptsAsync(db, null, scope.CollegeId, rows, ct);

            return new HostelFeeListResult
            {
                Items = items,
                TotalCount = total,
                Page = p,
                PageSize = ps,
                TotalBilled = summary.Billed,
                TotalPaid = summary.Paid,
                TotalDue = summary.Due,
                OverdueCount = summary.Overdue
            };
        }, ct);

    public Task<HostelFeeLedgerDto> GetFeeLedgerAsync(HostelScope scope, long feeLedgerId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetFeeLedgerInternalAsync(db, null, scope.CollegeId, feeLedgerId, ct), ct);

    public Task<HostelFeeLedgerDto> CreateFeeLedgerAsync(HostelScope scope, SaveHostelFeeLedgerRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long? StudentId, long BlockId, long? CampusId, string RoomNumber)>(new CommandDefinition(
                "SELECT resident_id, student_id, block_id, campus_id, room_number FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { req.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));
            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Resident not found.");

            var total = req.HostelRent + req.MessFee;
            var status = total == 0 ? "Paid" : req.DueDate.Date < DateTime.UtcNow.Date ? "Overdue" : "Partial";
            var code = await NextCodeAsync(db, tx, "hostel_fee_ledgers", "ledger_code", "FEE", scope.CollegeId, ct);

            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_fee_ledgers
                    (college_id, campus_id, ledger_code, resident_id, student_id, block_id, room_number,
                     semester_label, academic_year_id, hostel_rent, mess_fee, total_amount, paid_amount, balance_amount,
                     due_date, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @ResidentId, @StudentId, @BlockId, @RoomNumber,
                     @Semester, @AcademicYearId, @HostelRent, @MessFee, @Total, 0, @Total,
                     @DueDate, @Status, @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = res.CampusId ?? scope.CampusId,
                Code = code,
                req.ResidentId,
                res.StudentId,
                res.BlockId,
                res.RoomNumber,
                Semester = req.Semester.Trim(),
                req.AcademicYearId,
                req.HostelRent,
                req.MessFee,
                Total = total,
                DueDate = req.DueDate.Date,
                Status = status,
                scope.ActorId
            }, tx, cancellationToken: ct));

            await SyncResidentFeeStatusAsync(db, tx, scope.CollegeId, req.ResidentId, scope.ActorId, ct);
            return await GetFeeLedgerInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelFeeLedgerDto> UpdateFeeLedgerAsync(HostelScope scope, long feeLedgerId, SaveHostelFeeLedgerRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var existing = await db.QuerySingleOrDefaultAsync<(long FeeLedgerId, long ResidentId, decimal PaidAmount)>(new CommandDefinition(
                "SELECT fee_ledger_id, resident_id, paid_amount FROM hostel_fee_ledgers WHERE fee_ledger_id=@FeeLedgerId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { FeeLedgerId = feeLedgerId, scope.CollegeId }, tx, cancellationToken: ct));
            if (existing.FeeLedgerId == 0)
                throw new ContractException(404, "HOSTEL_FEE_NOT_FOUND", "Fee ledger not found.");

            var total = req.HostelRent + req.MessFee;
            if (total < existing.PaidAmount)
                throw new ContractException(409, "HOSTEL_FEE_BELOW_PAID", $"Total fee ({total}) cannot be less than already paid amount ({existing.PaidAmount}).");

            var balance = total - existing.PaidAmount;
            var status = balance == 0 ? "Paid" : req.DueDate.Date < DateTime.UtcNow.Date ? "Overdue" : "Partial";

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_fee_ledgers
                SET semester_label=@Semester, academic_year_id=@AcademicYearId, hostel_rent=@HostelRent,
                    mess_fee=@MessFee, total_amount=@Total, balance_amount=@Balance, due_date=@DueDate,
                    status=@Status, updated_by=@ActorId
                WHERE fee_ledger_id=@FeeLedgerId AND college_id=@CollegeId
                """, new
            {
                Semester = req.Semester.Trim(),
                req.AcademicYearId,
                req.HostelRent,
                req.MessFee,
                Total = total,
                Balance = balance,
                DueDate = req.DueDate.Date,
                Status = status,
                scope.ActorId,
                FeeLedgerId = feeLedgerId,
                scope.CollegeId
            }, tx, cancellationToken: ct));

            await SyncResidentFeeStatusAsync(db, tx, scope.CollegeId, existing.ResidentId, scope.ActorId, ct);
            return await GetFeeLedgerInternalAsync(db, tx, scope.CollegeId, feeLedgerId, ct);
        }, ct);

    public Task<HostelFeeLedgerDto> RecordFeePaymentAsync(HostelScope scope, long feeLedgerId, RecordHostelFeePaymentRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var mode = RequireInSet(req.Mode, ValidPaymentModes, "Mode");
            var ledger = await db.QuerySingleOrDefaultAsync<(long FeeLedgerId, long ResidentId, decimal TotalAmount, decimal PaidAmount, decimal BalanceAmount)>(new CommandDefinition("""
                SELECT fee_ledger_id, resident_id, total_amount, paid_amount, balance_amount
                FROM hostel_fee_ledgers
                WHERE fee_ledger_id=@FeeLedgerId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE
                """, new { FeeLedgerId = feeLedgerId, scope.CollegeId }, tx, cancellationToken: ct));

            if (ledger.FeeLedgerId == 0)
                throw new ContractException(404, "HOSTEL_FEE_NOT_FOUND", "Fee ledger not found.");
            if (ledger.BalanceAmount <= 0)
                throw new ContractException(409, "HOSTEL_FEE_ALREADY_PAID", "This hostel fee ledger is already paid in full.");
            if (req.Amount > ledger.BalanceAmount)
                throw new ContractException(400, "HOSTEL_PAYMENT_EXCEEDS_BALANCE", $"Payment amount ({req.Amount}) exceeds remaining balance ({ledger.BalanceAmount}).");

            var receiptCount = await db.ExecuteScalarAsync<long>(new CommandDefinition(
                "SELECT COUNT(*) FROM hostel_fee_receipts WHERE college_id=@CollegeId",
                new { scope.CollegeId }, tx, cancellationToken: ct));
            var receiptNo = $"HST-RCP-{DateTime.UtcNow:yyMM}-{(receiptCount + 1):D4}";
            var paymentDate = (req.PaymentDate ?? DateTime.UtcNow).Date;

            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO hostel_fee_receipts
                    (college_id, fee_ledger_id, receipt_no, payment_date, amount, payment_mode, reference_no, remarks, created_by)
                VALUES
                    (@CollegeId, @FeeLedgerId, @ReceiptNo, @PaymentDate, @Amount, @Mode, @ReferenceNo, @Remarks, @ActorId)
                """, new
            {
                scope.CollegeId,
                FeeLedgerId = feeLedgerId,
                ReceiptNo = receiptNo,
                PaymentDate = paymentDate,
                req.Amount,
                Mode = mode,
                ReferenceNo = Clean(req.ReferenceNo),
                Remarks = Clean(req.Remarks),
                scope.ActorId
            }, tx, cancellationToken: ct));

            var newPaid = ledger.PaidAmount + req.Amount;
            var newBalance = Math.Max(0m, ledger.TotalAmount - newPaid);
            var newStatus = newBalance == 0m ? "Paid" : "Partial";

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_fee_ledgers
                SET paid_amount=@Paid, balance_amount=@Balance, status=@Status, updated_by=@ActorId
                WHERE fee_ledger_id=@FeeLedgerId AND college_id=@CollegeId
                """, new { Paid = newPaid, Balance = newBalance, Status = newStatus, scope.ActorId, FeeLedgerId = feeLedgerId, scope.CollegeId }, tx, cancellationToken: ct));

            await SyncResidentFeeStatusAsync(db, tx, scope.CollegeId, ledger.ResidentId, scope.ActorId, ct);
            return await GetFeeLedgerInternalAsync(db, tx, scope.CollegeId, feeLedgerId, ct);
        }, ct);

    public Task<IReadOnlyList<HostelFeeReceiptDto>> ListFeeReceiptsAsync(HostelScope scope, long feeLedgerId, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var exists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT fee_ledger_id FROM hostel_fee_ledgers WHERE fee_ledger_id=@FeeLedgerId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { FeeLedgerId = feeLedgerId, scope.CollegeId }, cancellationToken: ct));
            if (!exists.HasValue)
                throw new ContractException(404, "HOSTEL_FEE_NOT_FOUND", "Fee ledger not found.");

            var rows = await db.QueryAsync<HostelFeeReceiptDto>(new CommandDefinition("""
                SELECT receipt_id AS ReceiptId, receipt_no AS ReceiptNo, payment_date AS Date,
                       amount AS Amount, payment_mode AS Mode, reference_no AS ReferenceNo, remarks AS Remarks
                FROM hostel_fee_receipts
                WHERE college_id=@CollegeId AND fee_ledger_id=@FeeLedgerId
                ORDER BY receipt_id DESC
                """, new { scope.CollegeId, FeeLedgerId = feeLedgerId }, cancellationToken: ct));
            return (IReadOnlyList<HostelFeeReceiptDto>)rows.AsList();
        }, ct);

    private static async Task SyncResidentFeeStatusAsync(MySqlConnection db, MySqlTransaction tx, long collegeId, long residentId, long actorId, CancellationToken ct)
    {
        var statuses = (await db.QueryAsync<string>(new CommandDefinition(
            "SELECT status FROM hostel_fee_ledgers WHERE college_id=@CollegeId AND resident_id=@ResidentId AND deleted_at IS NULL",
            new { CollegeId = collegeId, ResidentId = residentId }, tx, cancellationToken: ct))).AsList();

        if (statuses.Count == 0) return;
        var resolved = statuses.Contains("Overdue") ? "Overdue" : statuses.Contains("Partial") ? "Partial" : "Paid";
        await db.ExecuteAsync(new CommandDefinition(
            "UPDATE hostel_residents SET fee_status=@Status, updated_by=@ActorId WHERE resident_id=@ResidentId AND college_id=@CollegeId",
            new { Status = resolved, ActorId = actorId, ResidentId = residentId, CollegeId = collegeId }, tx, cancellationToken: ct));
    }

    private static async Task<HostelFeeLedgerDto> GetFeeLedgerInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long feeLedgerId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<FeeLedgerRow>(new CommandDefinition("""
            SELECT f.fee_ledger_id AS FeeLedgerId, f.ledger_code AS LedgerCode, f.resident_id AS ResidentId,
                   f.student_id AS StudentId, res.student_name AS StudentName, res.roll_no AS RollNo,
                   f.block_id AS BlockId, b.block_name AS BlockName, f.room_number AS RoomNo,
                   f.semester_label AS Semester, f.academic_year_id AS AcademicYearId,
                   f.hostel_rent AS HostelRent, f.mess_fee AS MessFee, f.total_amount AS Total,
                   f.paid_amount AS Paid, f.balance_amount AS Balance, f.due_date AS DueDate, f.status AS Status
            FROM hostel_fee_ledgers f
            JOIN hostel_residents res ON res.resident_id=f.resident_id
            JOIN hostel_blocks b ON b.block_id=f.block_id AND b.deleted_at IS NULL
            WHERE f.fee_ledger_id=@FeeLedgerId AND f.college_id=@CollegeId AND f.deleted_at IS NULL
            """, new { FeeLedgerId = feeLedgerId, CollegeId = collegeId }, tx, cancellationToken: ct));
        if (row is null)
            throw new ContractException(404, "HOSTEL_FEE_NOT_FOUND", "Fee ledger not found.");

        var list = await AttachReceiptsAsync(db, tx, collegeId, [row], ct);
        return list[0];
    }

    private static async Task<List<HostelFeeLedgerDto>> AttachReceiptsAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, List<FeeLedgerRow> rows, CancellationToken ct)
    {
        if (rows.Count == 0) return new List<HostelFeeLedgerDto>();
        var ids = rows.Select(r => r.FeeLedgerId).ToArray();
        var receipts = (await db.QueryAsync<ReceiptDbRow>(new CommandDefinition("""
            SELECT receipt_id AS ReceiptId, fee_ledger_id AS FeeLedgerId, receipt_no AS ReceiptNo,
                   payment_date AS Date, amount AS Amount, payment_mode AS Mode,
                   reference_no AS ReferenceNo, remarks AS Remarks
            FROM hostel_fee_receipts
            WHERE college_id=@CollegeId AND fee_ledger_id IN @Ids
            ORDER BY receipt_id DESC
            """, new { CollegeId = collegeId, Ids = ids }, tx, cancellationToken: ct))).AsList();

        var lookup = receipts.GroupBy(r => r.FeeLedgerId).ToDictionary(
            g => g.Key,
            g => (IReadOnlyList<HostelFeeReceiptDto>)g.Select(x => new HostelFeeReceiptDto
            {
                ReceiptId = x.ReceiptId,
                ReceiptNo = x.ReceiptNo,
                Date = x.Date,
                Amount = x.Amount,
                Mode = x.Mode,
                ReferenceNo = x.ReferenceNo,
                Remarks = x.Remarks
            }).ToList());

        return rows.Select(r => new HostelFeeLedgerDto
        {
            FeeLedgerId = r.FeeLedgerId,
            LedgerCode = r.LedgerCode,
            ResidentId = r.ResidentId,
            StudentId = r.StudentId,
            StudentName = r.StudentName,
            RollNo = r.RollNo,
            BlockId = r.BlockId,
            BlockName = r.BlockName,
            RoomNo = r.RoomNo,
            Semester = r.Semester,
            AcademicYearId = r.AcademicYearId,
            HostelRent = r.HostelRent,
            MessFee = r.MessFee,
            Total = r.Total,
            Paid = r.Paid,
            Balance = r.Balance,
            DueDate = r.DueDate,
            Status = r.Status,
            Receipts = lookup.GetValueOrDefault(r.FeeLedgerId) ?? Array.Empty<HostelFeeReceiptDto>()
        }).ToList();
    }

    // -------------------------------------------------------------------------
    // NOTICES & SAFETY SETTINGS
    // -------------------------------------------------------------------------

    public Task<HostelPageResult<HostelNoticeDto>> ListNoticesAsync(HostelScope scope, string? audience, string? category, bool? pinned, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Audience = Clean(audience),
                Category = Clean(category),
                Pinned = pinned.HasValue ? (pinned.Value ? 1 : 0) : (int?)null,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_notices
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                  AND (@CampusId IS NULL OR campus_id=@CampusId OR campus_id IS NULL)
                  AND (@Audience IS NULL OR audience=@Audience)
                  AND (@Category IS NULL OR category=@Category)
                  AND (@Pinned IS NULL OR is_pinned=@Pinned)
                  AND (@Search IS NULL OR title LIKE CONCAT('%',@Search,'%') OR body LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));
            var items = (await db.QueryAsync<HostelNoticeDto>(new CommandDefinition($"""
                SELECT notice_id AS NoticeId, notice_code AS NoticeCode, title AS Title, audience AS Audience,
                       category AS Category, published_date AS Date, is_pinned AS Pinned, body AS Body
                {whereSql}
                ORDER BY is_pinned DESC, published_date DESC, notice_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelPageResult<HostelNoticeDto> { Items = items, TotalCount = total, Page = p, PageSize = ps };
        }, ct);

    public Task<HostelNoticeDto> CreateNoticeAsync(HostelScope scope, SaveHostelNoticeRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var code = await NextCodeAsync(db, tx, "hostel_notices", "notice_code", "NTC", scope.CollegeId, ct);
            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_notices
                    (college_id, campus_id, notice_code, title, audience, category, published_date, is_pinned, body, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @Title, @Audience, @Category, @PublishedDate, @Pinned, @Body, @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                scope.CampusId,
                Code = code,
                Title = req.Title.Trim(),
                Audience = req.Audience.Trim(),
                Category = req.Category.Trim(),
                PublishedDate = (req.Date ?? DateTime.UtcNow).Date,
                Pinned = req.Pinned ? 1 : 0,
                Body = req.Body.Trim(),
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetNoticeInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelNoticeDto> UpdateNoticeAsync(HostelScope scope, long noticeId, SaveHostelNoticeRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var rows = await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_notices
                SET title=@Title, audience=@Audience, category=@Category,
                    published_date=COALESCE(@PublishedDate, published_date),
                    is_pinned=@Pinned, body=@Body, updated_by=@ActorId
                WHERE notice_id=@NoticeId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new
            {
                NoticeId = noticeId,
                scope.CollegeId,
                Title = req.Title.Trim(),
                Audience = req.Audience.Trim(),
                Category = req.Category.Trim(),
                PublishedDate = req.Date?.Date,
                Pinned = req.Pinned ? 1 : 0,
                Body = req.Body.Trim(),
                scope.ActorId
            }, tx, cancellationToken: ct));

            if (rows == 0)
                throw new ContractException(404, "HOSTEL_NOTICE_NOT_FOUND", "Hostel notice not found.");

            return await GetNoticeInternalAsync(db, tx, scope.CollegeId, noticeId, ct);
        }, ct);

    public Task<HostelNoticeDto> SetNoticePinAsync(HostelScope scope, long noticeId, bool pinned, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var rows = await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_notices SET is_pinned=@Pinned, updated_by=@ActorId WHERE notice_id=@NoticeId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { Pinned = pinned ? 1 : 0, scope.ActorId, NoticeId = noticeId, scope.CollegeId }, tx, cancellationToken: ct));
            if (rows == 0)
                throw new ContractException(404, "HOSTEL_NOTICE_NOT_FOUND", "Hostel notice not found.");
            return await GetNoticeInternalAsync(db, tx, scope.CollegeId, noticeId, ct);
        }, ct);

    public Task DeleteNoticeAsync(HostelScope scope, long noticeId, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var rows = await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_notices SET deleted_at=UTC_TIMESTAMP(), updated_by=@ActorId WHERE notice_id=@NoticeId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { NoticeId = noticeId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            if (rows == 0)
                throw new ContractException(404, "HOSTEL_NOTICE_NOT_FOUND", "Hostel notice not found.");
            return true;
        }, ct);

    private static async Task<HostelNoticeDto> GetNoticeInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long noticeId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelNoticeDto>(new CommandDefinition("""
            SELECT notice_id AS NoticeId, notice_code AS NoticeCode, title AS Title, audience AS Audience,
                   category AS Category, published_date AS Date, is_pinned AS Pinned, body AS Body
            FROM hostel_notices
            WHERE notice_id=@NoticeId AND college_id=@CollegeId AND deleted_at IS NULL
            """, new { NoticeId = noticeId, CollegeId = collegeId }, tx, cancellationToken: ct));
        return row ?? throw new ContractException(404, "HOSTEL_NOTICE_NOT_FOUND", "Hostel notice not found.");
    }

    public Task<HostelSafetyInfoDto> GetSafetyInfoAsync(HostelScope scope, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var row = await db.QuerySingleOrDefaultAsync<SafetyDbRow>(new CommandDefinition("""
                SELECT boys_curfew AS BoysCurfew, girls_curfew AS GirlsCurfew, visiting_hours AS VisitingHours,
                       security_control_phone AS SecurityControlPhone, anti_ragging_helpline AS AntiRaggingHelpline,
                       ambulance_phone AS AmbulancePhone, additional_rules_json AS AdditionalRulesJson, updated_at AS UpdatedAt
                FROM hostel_safety_settings
                WHERE college_id=@CollegeId
                """, new { scope.CollegeId }, cancellationToken: ct));

            return row is null
                ? new HostelSafetyInfoDto()
                : new HostelSafetyInfoDto
                {
                    BoysCurfew = row.BoysCurfew,
                    GirlsCurfew = row.GirlsCurfew,
                    VisitingHours = row.VisitingHours,
                    SecurityControlPhone = row.SecurityControlPhone,
                    AntiRaggingHelpline = row.AntiRaggingHelpline,
                    AmbulancePhone = row.AmbulancePhone,
                    AdditionalRules = ParseFacilities(row.AdditionalRulesJson),
                    UpdatedAt = row.UpdatedAt
                };
        }, ct);

    public Task<HostelSafetyInfoDto> SaveSafetyInfoAsync(HostelScope scope, SaveHostelSafetyInfoRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var rulesJson = SerializeFacilities(req.AdditionalRules);
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO hostel_safety_settings
                    (college_id, boys_curfew, girls_curfew, visiting_hours, security_control_phone,
                     anti_ragging_helpline, ambulance_phone, additional_rules_json, updated_by)
                VALUES
                    (@CollegeId, @BoysCurfew, @GirlsCurfew, @VisitingHours, @SecurityControlPhone,
                     @AntiRaggingHelpline, @AmbulancePhone, @RulesJson, @ActorId)
                ON DUPLICATE KEY UPDATE
                    boys_curfew=VALUES(boys_curfew),
                    girls_curfew=VALUES(girls_curfew),
                    visiting_hours=VALUES(visiting_hours),
                    security_control_phone=VALUES(security_control_phone),
                    anti_ragging_helpline=VALUES(anti_ragging_helpline),
                    ambulance_phone=VALUES(ambulance_phone),
                    additional_rules_json=VALUES(additional_rules_json),
                    updated_by=VALUES(updated_by)
                """, new
            {
                scope.CollegeId,
                BoysCurfew = Clean(req.BoysCurfew),
                GirlsCurfew = Clean(req.GirlsCurfew),
                VisitingHours = Clean(req.VisitingHours),
                SecurityControlPhone = Clean(req.SecurityControlPhone),
                AntiRaggingHelpline = Clean(req.AntiRaggingHelpline),
                AmbulancePhone = Clean(req.AmbulancePhone),
                RulesJson = rulesJson,
                scope.ActorId
            }, tx, cancellationToken: ct));

            var saved = await db.QuerySingleAsync<SafetyDbRow>(new CommandDefinition("""
                SELECT boys_curfew AS BoysCurfew, girls_curfew AS GirlsCurfew, visiting_hours AS VisitingHours,
                       security_control_phone AS SecurityControlPhone, anti_ragging_helpline AS AntiRaggingHelpline,
                       ambulance_phone AS AmbulancePhone, additional_rules_json AS AdditionalRulesJson, updated_at AS UpdatedAt
                FROM hostel_safety_settings
                WHERE college_id=@CollegeId
                """, new { scope.CollegeId }, tx, cancellationToken: ct));

            return new HostelSafetyInfoDto
            {
                BoysCurfew = saved.BoysCurfew,
                GirlsCurfew = saved.GirlsCurfew,
                VisitingHours = saved.VisitingHours,
                SecurityControlPhone = saved.SecurityControlPhone,
                AntiRaggingHelpline = saved.AntiRaggingHelpline,
                AmbulancePhone = saved.AmbulancePhone,
                AdditionalRules = ParseFacilities(saved.AdditionalRulesJson),
                UpdatedAt = saved.UpdatedAt
            };
        }, ct);

    // -------------------------------------------------------------------------
    // 9. HOSTEL REPORTS
    // -------------------------------------------------------------------------

    public Task<HostelReportsSummaryDto> GetReportsSummaryAsync(HostelScope scope, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var args = new { scope.CollegeId, scope.CampusId };
            var rows = (await db.QueryAsync<HostelReportBlockMatrixRowDto>(new CommandDefinition("""
                SELECT b.block_id AS BlockId, b.block_code AS Code, b.block_name AS Name,
                       b.block_type AS Type, b.warden_name AS Warden,
                       COALESCE(beds.TotalBeds, 0) AS TotalBeds,
                       COALESCE(beds.Occupied, 0) AS Occupied,
                       COALESCE(beds.TotalBeds, 0) - COALESCE(beds.Occupied, 0) AS Vacant,
                       CASE WHEN COALESCE(beds.TotalBeds, 0) > 0
                            THEN ROUND(COALESCE(beds.Occupied, 0) * 100.0 / beds.TotalBeds)
                            ELSE 0 END AS OccupancyPercent,
                       COALESCE(fees.Billed, 0) AS Billed,
                       COALESCE(fees.Collected, 0) AS Collected,
                       COALESCE(fees.Pending, 0) AS Pending,
                       COALESCE(cmp.OpenComplaints, 0) AS OpenComplaints
                FROM hostel_blocks b
                LEFT JOIN (
                    SELECT r.block_id,
                           COUNT(bd.bed_id) AS TotalBeds,
                           SUM(CASE WHEN bd.status='Occupied' THEN 1 ELSE 0 END) AS Occupied
                    FROM hostel_rooms r
                    JOIN hostel_beds bd ON bd.room_id=r.room_id AND bd.deleted_at IS NULL
                    WHERE r.college_id=@CollegeId AND r.deleted_at IS NULL
                    GROUP BY r.block_id
                ) beds ON beds.block_id=b.block_id
                LEFT JOIN (
                    SELECT block_id,
                           SUM(total_amount) AS Billed,
                           SUM(paid_amount) AS Collected,
                           SUM(balance_amount) AS Pending
                    FROM hostel_fee_ledgers
                    WHERE college_id=@CollegeId AND deleted_at IS NULL
                    GROUP BY block_id
                ) fees ON fees.block_id=b.block_id
                LEFT JOIN (
                    SELECT block_id, COUNT(*) AS OpenComplaints
                    FROM hostel_complaints
                    WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Resolved'
                    GROUP BY block_id
                ) cmp ON cmp.block_id=b.block_id
                WHERE b.college_id=@CollegeId AND b.deleted_at IS NULL
                  AND (@CampusId IS NULL OR b.campus_id=@CampusId OR b.campus_id IS NULL)
                ORDER BY b.block_code, b.block_id
                """, args, cancellationToken: ct))).AsList();

            var totalBeds = rows.Sum(r => r.TotalBeds);
            var occ = rows.Sum(r => r.Occupied);
            return new HostelReportsSummaryDto
            {
                TotalBlocks = rows.Count,
                TotalBeds = totalBeds,
                OccupiedBeds = occ,
                VacantBeds = Math.Max(0, totalBeds - occ),
                OverallOccupancyPercent = totalBeds > 0 ? (int)Math.Round((double)occ / totalBeds * 100d) : 0,
                TotalBilled = rows.Sum(r => r.Billed),
                TotalCollected = rows.Sum(r => r.Collected),
                TotalPending = rows.Sum(r => r.Pending),
                OpenComplaints = rows.Sum(r => r.OpenComplaints),
                Blocks = rows
            };
        }, ct);

    private sealed class FeeLedgerRow
    {
        public long FeeLedgerId { get; set; }
        public string LedgerCode { get; set; } = string.Empty;
        public long ResidentId { get; set; }
        public long? StudentId { get; set; }
        public string StudentName { get; set; } = string.Empty;
        public string RollNo { get; set; } = string.Empty;
        public long BlockId { get; set; }
        public string BlockName { get; set; } = string.Empty;
        public string RoomNo { get; set; } = string.Empty;
        public string Semester { get; set; } = string.Empty;
        public long? AcademicYearId { get; set; }
        public decimal HostelRent { get; set; }
        public decimal MessFee { get; set; }
        public decimal Total { get; set; }
        public decimal Paid { get; set; }
        public decimal Balance { get; set; }
        public DateTime DueDate { get; set; }
        public string Status { get; set; } = string.Empty;
    }

    private sealed class ReceiptDbRow
    {
        public long ReceiptId { get; set; }
        public long FeeLedgerId { get; set; }
        public string ReceiptNo { get; set; } = string.Empty;
        public DateTime Date { get; set; }
        public decimal Amount { get; set; }
        public string Mode { get; set; } = string.Empty;
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
    }

    private sealed class SafetyDbRow
    {
        public string? BoysCurfew { get; set; }
        public string? GirlsCurfew { get; set; }
        public string? VisitingHours { get; set; }
        public string? SecurityControlPhone { get; set; }
        public string? AntiRaggingHelpline { get; set; }
        public string? AmbulancePhone { get; set; }
        public string? AdditionalRulesJson { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }
}
