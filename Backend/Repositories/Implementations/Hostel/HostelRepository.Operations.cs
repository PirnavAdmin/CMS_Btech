using BTech.DTOs.Hostel;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations.Hostel;

public sealed partial class HostelRepository
{
    // -------------------------------------------------------------------------
    // 6. DAILY OPERATIONS: ATTENDANCE, OUTPASSES, VISITORS
    // -------------------------------------------------------------------------

    public Task<HostelAttendanceSheetDto> GetAttendanceSheetAsync(HostelScope scope, DateTime date, long? blockId, string? search, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await BuildAttendanceSheetAsync(db, null, scope.CollegeId, date.Date, blockId, search, ct), ct);

    public Task<HostelAttendanceRowDto> MarkAttendanceAsync(HostelScope scope, MarkHostelAttendanceRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var status = RequireInSet(req.Status, ValidAttendanceStatuses, "Status");
            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long BlockId)>(new CommandDefinition(
                "SELECT resident_id, block_id FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out' FOR UPDATE",
                new { req.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));
            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Active hostel resident not found.");

            var date = req.Date.Date;
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO hostel_attendance (college_id, resident_id, block_id, attendance_date, status, remarks, marked_by)
                VALUES (@CollegeId, @ResidentId, @BlockId, @Date, @Status, @Remarks, @ActorId)
                ON DUPLICATE KEY UPDATE
                    status=VALUES(status),
                    remarks=VALUES(remarks),
                    block_id=VALUES(block_id),
                    marked_by=VALUES(marked_by)
                """, new
            {
                scope.CollegeId,
                req.ResidentId,
                res.BlockId,
                Date = date,
                Status = status,
                Remarks = Clean(req.Remarks),
                scope.ActorId
            }, tx, cancellationToken: ct));

            var sheet = await BuildAttendanceSheetAsync(db, tx, scope.CollegeId, date, null, null, ct);
            return sheet.Residents.First(r => r.ResidentId == req.ResidentId);
        }, ct);

    public Task<HostelAttendanceSheetDto> BulkMarkAttendanceAsync(HostelScope scope, BulkHostelAttendanceRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var date = req.Date.Date;
            foreach (var item in req.Items)
            {
                var status = RequireInSet(item.Status, ValidAttendanceStatuses, "Status");
                var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long BlockId)>(new CommandDefinition(
                    "SELECT resident_id, block_id FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL AND status<>'Checked Out'",
                    new { item.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));
                if (res.ResidentId == 0)
                    throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", $"Active resident {item.ResidentId} not found.");

                await db.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO hostel_attendance (college_id, resident_id, block_id, attendance_date, status, remarks, marked_by)
                    VALUES (@CollegeId, @ResidentId, @BlockId, @Date, @Status, @Remarks, @ActorId)
                    ON DUPLICATE KEY UPDATE
                        status=VALUES(status),
                        remarks=VALUES(remarks),
                        block_id=VALUES(block_id),
                        marked_by=VALUES(marked_by)
                    """, new
                {
                    scope.CollegeId,
                    item.ResidentId,
                    res.BlockId,
                    Date = date,
                    Status = status,
                    Remarks = Clean(item.Remarks),
                    scope.ActorId
                }, tx, cancellationToken: ct));
            }

            return await BuildAttendanceSheetAsync(db, tx, scope.CollegeId, date, null, null, ct);
        }, ct);

    public Task<HostelAttendanceSheetDto> MarkAllPresentAsync(HostelScope scope, MarkAllPresentRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var date = req.Date.Date;
            await db.ExecuteAsync(new CommandDefinition("""
                INSERT INTO hostel_attendance (college_id, resident_id, block_id, attendance_date, status, marked_by)
                SELECT res.college_id, res.resident_id, res.block_id, @Date, 'Present', @ActorId
                FROM hostel_residents res
                WHERE res.college_id=@CollegeId AND res.deleted_at IS NULL AND res.status<>'Checked Out'
                  AND (@BlockId IS NULL OR res.block_id=@BlockId)
                ON DUPLICATE KEY UPDATE
                    status='Present',
                    marked_by=VALUES(marked_by)
                """, new { Date = date, scope.ActorId, scope.CollegeId, req.BlockId }, tx, cancellationToken: ct));

            return await BuildAttendanceSheetAsync(db, tx, scope.CollegeId, date, req.BlockId, null, ct);
        }, ct);

    private static async Task<HostelAttendanceSheetDto> BuildAttendanceSheetAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, DateTime date, long? blockId, string? search, CancellationToken ct)
    {
        var rows = (await db.QueryAsync<HostelAttendanceRowDto>(new CommandDefinition("""
            SELECT res.resident_id AS ResidentId, res.roll_no AS RollNo, res.student_name AS Name,
                   res.block_id AS BlockId, b.block_name AS BlockName, res.room_number AS RoomNo,
                   res.bed_label AS BedLabel, res.branch_name AS Branch, res.academic_year_label AS Year,
                   COALESCE(att.status, CASE WHEN res.status='On Outpass' THEN 'Outpass' ELSE 'Present' END) AS Status,
                   CASE WHEN att.attendance_id IS NOT NULL THEN 1 ELSE 0 END AS IsMarked,
                   att.remarks AS Remarks
            FROM hostel_residents res
            JOIN hostel_blocks b ON b.block_id=res.block_id AND b.deleted_at IS NULL
            LEFT JOIN hostel_attendance att
              ON att.college_id=res.college_id AND att.resident_id=res.resident_id AND att.attendance_date=@Date
            WHERE res.college_id=@CollegeId AND res.deleted_at IS NULL AND res.status<>'Checked Out'
              AND (@BlockId IS NULL OR res.block_id=@BlockId)
              AND (@Search IS NULL OR res.student_name LIKE CONCAT('%',@Search,'%')
                   OR res.roll_no LIKE CONCAT('%',@Search,'%')
                   OR res.room_number LIKE CONCAT('%',@Search,'%'))
            ORDER BY b.block_code, res.room_number, res.student_name
            """, new { Date = date, CollegeId = collegeId, BlockId = blockId, Search = Clean(search) }, tx, cancellationToken: ct))).AsList();

        return new HostelAttendanceSheetDto
        {
            Date = date.ToString("yyyy-MM-dd"),
            PresentCount = rows.Count(r => r.Status == "Present"),
            AbsentCount = rows.Count(r => r.Status == "Absent"),
            OutpassCount = rows.Count(r => r.Status == "Outpass"),
            MedicalCount = rows.Count(r => r.Status == "Medical"),
            Residents = rows
        };
    }

    // -------------------------------------------------------------------------
    // OUTPASSES
    // -------------------------------------------------------------------------

    public Task<HostelOutpassListResult> ListOutpassesAsync(HostelScope scope, string? status, string? type, long? blockId, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Status = Clean(status),
                Type = Clean(type),
                BlockId = blockId,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_outpasses o
                JOIN hostel_residents res ON res.resident_id=o.resident_id
                JOIN hostel_blocks b ON b.block_id=o.block_id AND b.deleted_at IS NULL
                WHERE o.college_id=@CollegeId AND o.deleted_at IS NULL
                  AND (@CampusId IS NULL OR o.campus_id=@CampusId OR o.campus_id IS NULL)
                  AND (@Status IS NULL OR o.status=@Status)
                  AND (@Type IS NULL OR o.outpass_type=@Type)
                  AND (@BlockId IS NULL OR o.block_id=@BlockId)
                  AND (@Search IS NULL OR o.outpass_code LIKE CONCAT('%',@Search,'%')
                       OR res.student_name LIKE CONCAT('%',@Search,'%')
                       OR res.roll_no LIKE CONCAT('%',@Search,'%')
                       OR o.destination LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var counts = await db.QuerySingleAsync<(int Pending, int Out, int Overdue, int Returned, int Rejected)>(new CommandDefinition("""
                SELECT
                    COALESCE(SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Out' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Overdue' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Returned' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END), 0)
                FROM hostel_outpasses
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                """, new { scope.CollegeId }, cancellationToken: ct));

            var items = (await db.QueryAsync<HostelOutpassDto>(new CommandDefinition($"""
                SELECT o.outpass_id AS OutpassId, o.outpass_code AS OutpassCode, o.resident_id AS ResidentId,
                       res.student_name AS StudentName, res.roll_no AS RollNo, o.block_id AS BlockId,
                       b.block_name AS BlockName, o.room_number AS RoomNo, o.outpass_type AS Type,
                       o.from_date AS FromDate, o.to_date AS ToDate, o.out_time AS OutTime,
                       o.return_time AS ReturnTime, o.destination AS Destination, o.reason AS Reason,
                       o.parent_verified AS ParentVerified, o.status AS Status, o.remarks AS Remarks
                {whereSql}
                ORDER BY FIELD(o.status,'Overdue','Pending','Out','Returned','Rejected'), o.outpass_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelOutpassListResult
            {
                Items = items,
                TotalCount = total,
                Page = p,
                PageSize = ps,
                PendingCount = counts.Pending,
                OutCount = counts.Out,
                OverdueCount = counts.Overdue,
                ReturnedCount = counts.Returned,
                RejectedCount = counts.Rejected
            };
        }, ct);

    public Task<HostelOutpassDto> CreateOutpassAsync(HostelScope scope, CreateHostelOutpassRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var type = RequireInSet(req.Type, ValidOutpassTypes, "Type");
            if (req.ToDate.Date < req.FromDate.Date)
                throw new ContractException(400, "HOSTEL_INVALID_DATES", "ToDate cannot be earlier than FromDate.");

            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long BlockId, long? CampusId, string RoomNumber, string Status)>(new CommandDefinition(
                "SELECT resident_id, block_id, campus_id, room_number, status FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { req.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));

            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Hostel resident not found.");
            if (res.Status == "Checked Out")
                throw new ContractException(409, "HOSTEL_RESIDENT_CHECKED_OUT", "Cannot issue an outpass for a checked-out resident.");

            var code = await NextCodeAsync(db, tx, "hostel_outpasses", "outpass_code", "OUT", scope.CollegeId, ct);
            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_outpasses
                    (college_id, campus_id, outpass_code, resident_id, block_id, room_number,
                     outpass_type, from_date, to_date, destination, reason, parent_verified, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @ResidentId, @BlockId, @RoomNumber,
                     @Type, @FromDate, @ToDate, @Destination, @Reason, @ParentVerified, 'Pending', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = res.CampusId ?? scope.CampusId,
                Code = code,
                req.ResidentId,
                res.BlockId,
                res.RoomNumber,
                Type = type,
                FromDate = req.FromDate.Date,
                ToDate = req.ToDate.Date,
                Destination = req.Destination.Trim(),
                Reason = req.Reason.Trim(),
                ParentVerified = req.ParentVerified ? 1 : 0,
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetOutpassInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelOutpassDto> ApproveAndOutOutpassAsync(HostelScope scope, long outpassId, ApproveOutpassRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var row = await db.QuerySingleOrDefaultAsync<(long OutpassId, long ResidentId, string Status)>(new CommandDefinition(
                "SELECT outpass_id, resident_id, status FROM hostel_outpasses WHERE outpass_id=@OutpassId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));
            if (row.OutpassId == 0)
                throw new ContractException(404, "HOSTEL_OUTPASS_NOT_FOUND", "Outpass not found.");
            if (row.Status != "Pending")
                throw new ContractException(409, "HOSTEL_OUTPASS_STATUS", $"Only Pending outpasses can be approved out (current: {row.Status}).");

            var outTime = Clean(req.OutTime) ?? NowTimeLabel();
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_outpasses
                SET status='Out', out_time=@OutTime, parent_verified=@ParentVerified,
                    remarks=COALESCE(@Remarks, remarks), approved_by=@ActorId, approved_at=UTC_TIMESTAMP(), updated_by=@ActorId
                WHERE outpass_id=@OutpassId AND college_id=@CollegeId
                """, new
            {
                OutTime = outTime,
                ParentVerified = req.ParentVerified ? 1 : 0,
                Remarks = Clean(req.Remarks),
                scope.ActorId,
                OutpassId = outpassId,
                scope.CollegeId
            }, tx, cancellationToken: ct));

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_residents SET status='On Outpass', updated_by=@ActorId
                WHERE resident_id=@ResidentId AND college_id=@CollegeId AND status='Active'
                """, new { row.ResidentId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));

            return await GetOutpassInternalAsync(db, tx, scope.CollegeId, outpassId, ct);
        }, ct);

    public Task<HostelOutpassDto> RejectOutpassAsync(HostelScope scope, long outpassId, OutpassDecisionRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_outpasses WHERE outpass_id=@OutpassId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_OUTPASS_NOT_FOUND", "Outpass not found.");
            if (status != "Pending")
                throw new ContractException(409, "HOSTEL_OUTPASS_STATUS", $"Only Pending outpasses can be rejected (current: {status}).");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_outpasses SET status='Rejected', remarks=COALESCE(@Remarks, remarks), updated_by=@ActorId
                WHERE outpass_id=@OutpassId AND college_id=@CollegeId
                """, new { Remarks = Clean(req.Remarks), scope.ActorId, OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetOutpassInternalAsync(db, tx, scope.CollegeId, outpassId, ct);
        }, ct);

    public Task<HostelOutpassDto> ReturnOutpassAsync(HostelScope scope, long outpassId, ReturnOutpassRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var row = await db.QuerySingleOrDefaultAsync<(long OutpassId, long ResidentId, string Status)>(new CommandDefinition(
                "SELECT outpass_id, resident_id, status FROM hostel_outpasses WHERE outpass_id=@OutpassId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));
            if (row.OutpassId == 0)
                throw new ContractException(404, "HOSTEL_OUTPASS_NOT_FOUND", "Outpass not found.");
            if (row.Status is not ("Out" or "Overdue"))
                throw new ContractException(409, "HOSTEL_OUTPASS_STATUS", $"Only Out or Overdue outpasses can be marked returned (current: {row.Status}).");

            var returnTime = Clean(req.ReturnTime) ?? NowTimeLabel();
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_outpasses
                SET status='Returned', return_time=@ReturnTime, remarks=COALESCE(@Remarks, remarks),
                    returned_at=UTC_TIMESTAMP(), updated_by=@ActorId
                WHERE outpass_id=@OutpassId AND college_id=@CollegeId
                """, new { ReturnTime = returnTime, Remarks = Clean(req.Remarks), scope.ActorId, OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_residents SET status='Active', updated_by=@ActorId
                WHERE resident_id=@ResidentId AND college_id=@CollegeId AND status='On Outpass'
                """, new { row.ResidentId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));

            return await GetOutpassInternalAsync(db, tx, scope.CollegeId, outpassId, ct);
        }, ct);

    public Task<HostelOutpassDto> UpdateOutpassStatusAsync(HostelScope scope, long outpassId, string status, string? remarks, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var normalized = RequireInSet(status, ValidOutpassStatuses, "Status");
            var row = await db.QuerySingleOrDefaultAsync<(long OutpassId, long ResidentId)>(new CommandDefinition(
                "SELECT outpass_id, resident_id FROM hostel_outpasses WHERE outpass_id=@OutpassId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));
            if (row.OutpassId == 0)
                throw new ContractException(404, "HOSTEL_OUTPASS_NOT_FOUND", "Outpass not found.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_outpasses SET status=@Status, remarks=COALESCE(@Remarks, remarks), updated_by=@ActorId
                WHERE outpass_id=@OutpassId AND college_id=@CollegeId
                """, new { Status = normalized, Remarks = Clean(remarks), scope.ActorId, OutpassId = outpassId, scope.CollegeId }, tx, cancellationToken: ct));

            if (normalized is "Out" or "Overdue")
            {
                await db.ExecuteAsync(new CommandDefinition(
                    "UPDATE hostel_residents SET status='On Outpass', updated_by=@ActorId WHERE resident_id=@ResidentId AND college_id=@CollegeId AND status='Active'",
                    new { row.ResidentId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            }
            else if (normalized == "Returned")
            {
                await db.ExecuteAsync(new CommandDefinition(
                    "UPDATE hostel_residents SET status='Active', updated_by=@ActorId WHERE resident_id=@ResidentId AND college_id=@CollegeId AND status='On Outpass'",
                    new { row.ResidentId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            }

            return await GetOutpassInternalAsync(db, tx, scope.CollegeId, outpassId, ct);
        }, ct);

    private static async Task<HostelOutpassDto> GetOutpassInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long outpassId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelOutpassDto>(new CommandDefinition("""
            SELECT o.outpass_id AS OutpassId, o.outpass_code AS OutpassCode, o.resident_id AS ResidentId,
                   res.student_name AS StudentName, res.roll_no AS RollNo, o.block_id AS BlockId,
                   b.block_name AS BlockName, o.room_number AS RoomNo, o.outpass_type AS Type,
                   o.from_date AS FromDate, o.to_date AS ToDate, o.out_time AS OutTime,
                   o.return_time AS ReturnTime, o.destination AS Destination, o.reason AS Reason,
                   o.parent_verified AS ParentVerified, o.status AS Status, o.remarks AS Remarks
            FROM hostel_outpasses o
            JOIN hostel_residents res ON res.resident_id=o.resident_id
            JOIN hostel_blocks b ON b.block_id=o.block_id AND b.deleted_at IS NULL
            WHERE o.outpass_id=@OutpassId AND o.college_id=@CollegeId AND o.deleted_at IS NULL
            """, new { OutpassId = outpassId, CollegeId = collegeId }, tx, cancellationToken: ct));

        return row is null
            ? throw new ContractException(404, "HOSTEL_OUTPASS_NOT_FOUND", "Outpass not found.")
            : row;
    }

    // -------------------------------------------------------------------------
    // VISITORS LOG
    // -------------------------------------------------------------------------

    public Task<HostelVisitorListResult> ListVisitorsAsync(HostelScope scope, string? status, long? blockId, DateTime? visitDate, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Status = Clean(status),
                BlockId = blockId,
                VisitDate = visitDate?.Date,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_visitors v
                JOIN hostel_residents res ON res.resident_id=v.resident_id
                JOIN hostel_blocks b ON b.block_id=v.block_id AND b.deleted_at IS NULL
                WHERE v.college_id=@CollegeId AND v.deleted_at IS NULL
                  AND (@CampusId IS NULL OR v.campus_id=@CampusId OR v.campus_id IS NULL)
                  AND (@Status IS NULL OR v.status=@Status)
                  AND (@BlockId IS NULL OR v.block_id=@BlockId)
                  AND (@VisitDate IS NULL OR v.visit_date=@VisitDate)
                  AND (@Search IS NULL OR v.visitor_name LIKE CONCAT('%',@Search,'%')
                       OR v.pass_code LIKE CONCAT('%',@Search,'%')
                       OR res.student_name LIKE CONCAT('%',@Search,'%')
                       OR res.roll_no LIKE CONCAT('%',@Search,'%')
                       OR v.phone LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var counts = await db.QuerySingleAsync<(int Inside, int CheckedOut)>(new CommandDefinition("""
                SELECT
                    COALESCE(SUM(CASE WHEN status='Inside' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Checked Out' THEN 1 ELSE 0 END), 0)
                FROM hostel_visitors
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                """, new { scope.CollegeId }, cancellationToken: ct));

            var items = (await db.QueryAsync<HostelVisitorDto>(new CommandDefinition($"""
                SELECT v.visitor_id AS VisitorId, v.pass_code AS PassCode, v.visitor_name AS VisitorName,
                       v.relation_name AS Relation, v.phone AS Phone, v.resident_id AS ResidentId,
                       res.student_name AS StudentName, res.roll_no AS RollNo, v.block_id AS BlockId,
                       b.block_name AS BlockName, v.room_number AS RoomNo, v.id_proof AS IdProof,
                       v.purpose AS Purpose, v.visit_date AS Date, v.check_in_time AS CheckIn,
                       v.check_out_time AS CheckOut, v.status AS Status
                {whereSql}
                ORDER BY FIELD(v.status,'Inside','Checked Out'), v.visit_date DESC, v.visitor_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelVisitorListResult
            {
                Items = items,
                TotalCount = total,
                Page = p,
                PageSize = ps,
                InsideCount = counts.Inside,
                CheckedOutCount = counts.CheckedOut
            };
        }, ct);

    public Task<HostelVisitorDto> CreateVisitorAsync(HostelScope scope, CreateHostelVisitorRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long BlockId, long? CampusId, string RoomNumber, string Status)>(new CommandDefinition(
                "SELECT resident_id, block_id, campus_id, room_number, status FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { req.ResidentId, scope.CollegeId }, tx, cancellationToken: ct));

            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Resident not found.");
            if (res.Status == "Checked Out")
                throw new ContractException(409, "HOSTEL_RESIDENT_CHECKED_OUT", "Cannot log visitor for a checked-out resident.");

            var code = await NextCodeAsync(db, tx, "hostel_visitors", "pass_code", "VIS", scope.CollegeId, ct);
            var checkIn = Clean(req.CheckIn) ?? NowTimeLabel();
            var visitDate = (req.Date ?? DateTime.UtcNow).Date;

            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_visitors
                    (college_id, campus_id, pass_code, visitor_name, relation_name, phone,
                     resident_id, block_id, room_number, id_proof, purpose, visit_date, check_in_time, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @VisitorName, @Relation, @Phone,
                     @ResidentId, @BlockId, @RoomNumber, @IdProof, @Purpose, @VisitDate, @CheckIn, 'Inside', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = res.CampusId ?? scope.CampusId,
                Code = code,
                VisitorName = req.VisitorName.Trim(),
                Relation = req.Relation.Trim(),
                Phone = req.Phone.Trim(),
                req.ResidentId,
                res.BlockId,
                res.RoomNumber,
                IdProof = req.IdProof.Trim(),
                Purpose = req.Purpose.Trim(),
                VisitDate = visitDate,
                CheckIn = checkIn,
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetVisitorInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelVisitorDto> CheckOutVisitorAsync(HostelScope scope, long visitorId, VisitorCheckoutRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_visitors WHERE visitor_id=@VisitorId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { VisitorId = visitorId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_VISITOR_NOT_FOUND", "Visitor record not found.");
            if (status == "Checked Out")
                throw new ContractException(409, "HOSTEL_VISITOR_CHECKED_OUT", "Visitor is already checked out.");

            var checkOut = Clean(req.CheckOut) ?? NowTimeLabel();
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_visitors SET status='Checked Out', check_out_time=@CheckOut, updated_by=@ActorId
                WHERE visitor_id=@VisitorId AND college_id=@CollegeId
                """, new { CheckOut = checkOut, scope.ActorId, VisitorId = visitorId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetVisitorInternalAsync(db, tx, scope.CollegeId, visitorId, ct);
        }, ct);

    private static async Task<HostelVisitorDto> GetVisitorInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long visitorId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelVisitorDto>(new CommandDefinition("""
            SELECT v.visitor_id AS VisitorId, v.pass_code AS PassCode, v.visitor_name AS VisitorName,
                   v.relation_name AS Relation, v.phone AS Phone, v.resident_id AS ResidentId,
                   res.student_name AS StudentName, res.roll_no AS RollNo, v.block_id AS BlockId,
                   b.block_name AS BlockName, v.room_number AS RoomNo, v.id_proof AS IdProof,
                   v.purpose AS Purpose, v.visit_date AS Date, v.check_in_time AS CheckIn,
                   v.check_out_time AS CheckOut, v.status AS Status
            FROM hostel_visitors v
            JOIN hostel_residents res ON res.resident_id=v.resident_id
            JOIN hostel_blocks b ON b.block_id=v.block_id AND b.deleted_at IS NULL
            WHERE v.visitor_id=@VisitorId AND v.college_id=@CollegeId AND v.deleted_at IS NULL
            """, new { VisitorId = visitorId, CollegeId = collegeId }, tx, cancellationToken: ct));

        return row is null
            ? throw new ContractException(404, "HOSTEL_VISITOR_NOT_FOUND", "Visitor record not found.")
            : row;
    }
}
