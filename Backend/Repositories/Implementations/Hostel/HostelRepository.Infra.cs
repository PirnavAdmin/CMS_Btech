using BTech.DTOs.Hostel;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations.Hostel;

public sealed partial class HostelRepository
{
    // -------------------------------------------------------------------------
    // 1. DASHBOARD & STUDENT LOOKUP
    // -------------------------------------------------------------------------

    public Task<HostelDashboardDto> GetDashboardAsync(HostelScope scope, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var args = new { scope.CollegeId, scope.CampusId };

            var blockRows = (await db.QueryAsync<BlockStatRow>(new CommandDefinition("""
                SELECT b.block_id AS BlockId, b.block_code AS Code, b.block_name AS Name, b.block_type AS Type,
                       b.warden_name AS Warden, b.warden_phone AS WardenPhone,
                       COUNT(DISTINCT r.room_id) AS RoomCount,
                       COALESCE(SUM(CASE WHEN bd.bed_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS BedTotal,
                       COALESCE(SUM(CASE WHEN bd.status='Occupied' THEN 1 ELSE 0 END), 0) AS BedOccupied,
                       COALESCE(SUM(CASE WHEN bd.status='Available' THEN 1 ELSE 0 END), 0) AS BedAvailable,
                       COALESCE(SUM(CASE WHEN bd.status='Maintenance' THEN 1 ELSE 0 END), 0) AS BedMaintenance
                FROM hostel_blocks b
                LEFT JOIN hostel_rooms r ON r.block_id=b.block_id AND r.deleted_at IS NULL
                LEFT JOIN hostel_beds bd ON bd.room_id=r.room_id AND bd.deleted_at IS NULL
                WHERE b.college_id=@CollegeId AND b.deleted_at IS NULL
                  AND (@CampusId IS NULL OR b.campus_id=@CampusId OR b.campus_id IS NULL)
                GROUP BY b.block_id, b.block_code, b.block_name, b.block_type, b.warden_name, b.warden_phone
                ORDER BY b.block_code, b.block_id
                """, args, cancellationToken: ct))).AsList();

            var totalBlocks = blockRows.Count;
            var totalRooms = blockRows.Sum(x => x.RoomCount);
            var totalBeds = blockRows.Sum(x => x.BedTotal);
            var occupiedBeds = blockRows.Sum(x => x.BedOccupied);
            var availableBeds = blockRows.Sum(x => x.BedAvailable);
            var maintBeds = blockRows.Sum(x => x.BedMaintenance);

            var counts = await db.QuerySingleAsync<DashboardCountsRow>(new CommandDefinition("""
                SELECT
                    (SELECT COUNT(*) FROM hostel_residents WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Active','On Outpass')) AS ActiveResidents,
                    (SELECT COUNT(*) FROM hostel_allocations WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Pending') AS PendingAllocations,
                    (SELECT COUNT(*) FROM hostel_outpasses WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Pending') AS PendingOutpasses,
                    (SELECT COUNT(*) FROM hostel_outpasses WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Out','Overdue')) AS ActiveOutpasses,
                    (SELECT COUNT(*) FROM hostel_outpasses WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Overdue') AS OverdueOutpasses,
                    (SELECT COUNT(*) FROM hostel_complaints WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Resolved') AS OpenComplaints,
                    (SELECT COUNT(*) FROM hostel_complaints WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Resolved' AND priority IN ('Urgent','High')) AS UrgentComplaints,
                    (SELECT COUNT(*) FROM hostel_visitors WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Inside') AS VisitorsInside,
                    (SELECT COALESCE(SUM(total_amount),0) FROM hostel_fee_ledgers WHERE college_id=@CollegeId AND deleted_at IS NULL) AS TotalBilled,
                    (SELECT COALESCE(SUM(paid_amount),0) FROM hostel_fee_ledgers WHERE college_id=@CollegeId AND deleted_at IS NULL) AS TotalPaid
                """, args, cancellationToken: ct));

            var totalDue = Math.Max(0m, counts.TotalBilled - counts.TotalPaid);
            var paidPct = counts.TotalBilled > 0 ? (int)Math.Round(counts.TotalPaid / counts.TotalBilled * 100m) : 0;
            var occPct = totalBeds > 0 ? (int)Math.Round((double)occupiedBeds / totalBeds * 100d) : 0;

            var queue = new List<HostelQueueItemDto>();
            var pendingAllocs = await db.QueryAsync<HostelQueueItemDto>(new CommandDefinition("""
                SELECT 'Allocation' AS Category, allocation_id AS RecordId, request_code AS Code,
                       CONCAT(student_name, ' · ', request_type) AS Title,
                       CONCAT(COALESCE(preferred_type,'Hostel Room'), ' · Submitted ', DATE_FORMAT(submitted_on,'%d %b %Y')) AS Subtitle,
                       'Allocation' AS Badge
                FROM hostel_allocations
                WHERE college_id=@CollegeId AND deleted_at IS NULL AND status='Pending'
                ORDER BY submitted_on DESC, allocation_id DESC LIMIT 2
                """, args, cancellationToken: ct));
            queue.AddRange(pendingAllocs);

            var outpassQueue = await db.QueryAsync<HostelQueueItemDto>(new CommandDefinition("""
                SELECT 'Outpass' AS Category, o.outpass_id AS RecordId, o.outpass_code AS Code,
                       CONCAT(res.student_name, ' · ', o.outpass_type) AS Title,
                       CONCAT(o.room_number, ' -> ', o.destination) AS Subtitle,
                       o.status AS Badge
                FROM hostel_outpasses o
                JOIN hostel_residents res ON res.resident_id=o.resident_id
                WHERE o.college_id=@CollegeId AND o.deleted_at IS NULL AND o.status IN ('Pending','Overdue')
                ORDER BY FIELD(o.status,'Overdue','Pending'), o.outpass_id DESC LIMIT 3
                """, args, cancellationToken: ct));
            queue.AddRange(outpassQueue);

            var complaintQueue = await db.QueryAsync<HostelQueueItemDto>(new CommandDefinition("""
                SELECT 'Complaint' AS Category, complaint_id AS RecordId, ticket_code AS Code,
                       CONCAT(title, ' (', room_number, ')') AS Title,
                       CONCAT(category, ' · Raised ', DATE_FORMAT(raised_on,'%d %b %Y')) AS Subtitle,
                       priority AS Badge
                FROM hostel_complaints
                WHERE college_id=@CollegeId AND deleted_at IS NULL AND status<>'Resolved' AND priority IN ('Urgent','High')
                ORDER BY FIELD(priority,'Urgent','High'), complaint_id DESC LIMIT 2
                """, args, cancellationToken: ct));
            queue.AddRange(complaintQueue);

            var notices = (await db.QueryAsync<HostelNoticeDto>(new CommandDefinition("""
                SELECT notice_id AS NoticeId, notice_code AS NoticeCode, title AS Title, audience AS Audience,
                       category AS Category, published_date AS Date, is_pinned AS Pinned, body AS Body
                FROM hostel_notices
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                ORDER BY is_pinned DESC, published_date DESC, notice_id DESC
                LIMIT 4
                """, args, cancellationToken: ct))).AsList();

            return new HostelDashboardDto
            {
                TotalBlocks = totalBlocks,
                TotalRooms = totalRooms,
                TotalBeds = totalBeds,
                OccupiedBeds = occupiedBeds,
                AvailableBeds = availableBeds,
                MaintenanceBeds = maintBeds,
                OccupancyPercent = occPct,
                ActiveResidents = counts.ActiveResidents,
                PendingAllocations = counts.PendingAllocations,
                PendingOutpasses = counts.PendingOutpasses,
                ActiveOutpasses = counts.ActiveOutpasses,
                OverdueOutpasses = counts.OverdueOutpasses,
                OpenComplaints = counts.OpenComplaints,
                UrgentComplaints = counts.UrgentComplaints,
                VisitorsInside = counts.VisitorsInside,
                TotalBilled = counts.TotalBilled,
                TotalPaid = counts.TotalPaid,
                TotalDue = totalDue,
                PaidPercent = paidPct,
                BlockOccupancy = blockRows.Select(b => new HostelBlockSummaryDto
                {
                    BlockId = b.BlockId,
                    Code = b.Code,
                    Name = b.Name,
                    Type = b.Type,
                    Warden = b.Warden,
                    WardenPhone = b.WardenPhone,
                    BedTotal = b.BedTotal,
                    BedOccupied = b.BedOccupied,
                    BedAvailable = b.BedAvailable,
                    OccupancyPercent = b.BedTotal > 0 ? (int)Math.Round((double)b.BedOccupied / b.BedTotal * 100d) : 0
                }).ToList(),
                ActionQueue = queue,
                PinnedNotices = notices
            };
        }, ct);

    public Task<IReadOnlyList<HostelStudentLookupDto>> SearchCollegeStudentsAsync(HostelScope scope, string? search, int limit, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var max = limit <= 0 ? 50 : Math.Min(limit, 200);
            var q = Clean(search);
            var rows = await db.QueryAsync<HostelStudentLookupDto>(new CommandDefinition("""
                SELECT s.student_id AS StudentId, s.student_code AS RollNo, s.full_name AS Name,
                       s.gender AS Gender, b.branch_name AS Branch, s.mobile AS Phone,
                       s.email AS Email, ay.academic_year_name AS AcademicYear
                FROM students s
                LEFT JOIN branches b ON b.branch_id=s.branch_id
                LEFT JOIN academicyears ay ON ay.academic_year_id=s.academic_year_id
                WHERE s.college_id=@CollegeId AND s.status=1 AND s.deleted_at IS NULL
                  AND (@Search IS NULL OR s.student_code LIKE CONCAT('%',@Search,'%')
                       OR s.full_name LIKE CONCAT('%',@Search,'%')
                       OR COALESCE(s.mobile,'') LIKE CONCAT('%',@Search,'%'))
                ORDER BY s.full_name, s.student_id DESC
                LIMIT @Limit
                """, new { scope.CollegeId, Search = q, Limit = max }, cancellationToken: ct));
            return (IReadOnlyList<HostelStudentLookupDto>)rows.AsList();
        }, ct);

    // -------------------------------------------------------------------------
    // 2. HOSTEL BLOCKS
    // -------------------------------------------------------------------------

    public Task<HostelPageResult<HostelBlockDto>> ListBlocksAsync(HostelScope scope, string? search, string? type, string? status, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Search = Clean(search),
                Type = Clean(type),
                Status = Clean(status),
                Limit = ps,
                Offset = offset
            };

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                SELECT COUNT(*)
                FROM hostel_blocks b
                WHERE b.college_id=@CollegeId AND b.deleted_at IS NULL
                  AND (@CampusId IS NULL OR b.campus_id=@CampusId OR b.campus_id IS NULL)
                  AND (@Type IS NULL OR b.block_type=@Type)
                  AND (@Status IS NULL OR b.status=@Status)
                  AND (@Search IS NULL OR b.block_name LIKE CONCAT('%',@Search,'%')
                       OR b.block_code LIKE CONCAT('%',@Search,'%')
                       OR b.warden_name LIKE CONCAT('%',@Search,'%'))
                """, args, cancellationToken: ct));

            var rawRows = (await db.QueryAsync<BlockDbRow>(new CommandDefinition("""
                SELECT b.block_id AS BlockId, b.college_id AS CollegeId, b.campus_id AS CampusId,
                       b.block_code AS Code, b.block_name AS Name, b.block_type AS Type, b.floors AS Floors,
                       b.warden_name AS Warden, b.warden_phone AS WardenPhone, b.warden_email AS Email,
                       b.warden_user_id AS WardenUserId, b.total_rooms_planned AS TotalRoomsPlanned,
                       b.monthly_rent AS MonthlyRent, b.mess_fee AS MessFee, b.facilities_json AS FacilitiesJson,
                       b.established_year AS Established, b.notes AS Notes, b.status AS Status,
                       b.created_at AS CreatedAt, b.updated_at AS UpdatedAt,
                       COUNT(DISTINCT r.room_id) AS RoomCount,
                       COALESCE(SUM(CASE WHEN bd.bed_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS BedTotal,
                       COALESCE(SUM(CASE WHEN bd.status='Occupied' THEN 1 ELSE 0 END), 0) AS BedOccupied,
                       COALESCE(SUM(CASE WHEN bd.status='Available' THEN 1 ELSE 0 END), 0) AS BedAvailable
                FROM hostel_blocks b
                LEFT JOIN hostel_rooms r ON r.block_id=b.block_id AND r.deleted_at IS NULL
                LEFT JOIN hostel_beds bd ON bd.room_id=r.room_id AND bd.deleted_at IS NULL
                WHERE b.college_id=@CollegeId AND b.deleted_at IS NULL
                  AND (@CampusId IS NULL OR b.campus_id=@CampusId OR b.campus_id IS NULL)
                  AND (@Type IS NULL OR b.block_type=@Type)
                  AND (@Status IS NULL OR b.status=@Status)
                  AND (@Search IS NULL OR b.block_name LIKE CONCAT('%',@Search,'%')
                       OR b.block_code LIKE CONCAT('%',@Search,'%')
                       OR b.warden_name LIKE CONCAT('%',@Search,'%'))
                GROUP BY b.block_id
                ORDER BY b.block_code, b.block_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelPageResult<HostelBlockDto>
            {
                Items = rawRows.Select(MapBlock).ToList(),
                TotalCount = total,
                Page = p,
                PageSize = ps
            };
        }, ct);

    public Task<HostelBlockDto> GetBlockAsync(HostelScope scope, long blockId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetBlockInternalAsync(db, null, scope.CollegeId, blockId, ct), ct);

    public Task<HostelBlockDto> CreateBlockAsync(HostelScope scope, SaveHostelBlockRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var code = req.Code.Trim().ToUpperInvariant();
            var blockType = RequireInSet(req.Type, ValidBlockTypes, "Type");
            var status = RequireInSet(req.Status, ValidBlockStatuses, "Status");
            var facilitiesJson = SerializeFacilities(req.Facilities);
            var campusId = req.CampusId ?? scope.CampusId;

            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_blocks
                    (college_id, campus_id, block_code, block_name, block_type, floors,
                     warden_name, warden_phone, warden_email, warden_user_id, total_rooms_planned,
                     monthly_rent, mess_fee, facilities_json, established_year, notes, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @Name, @BlockType, @Floors,
                     @Warden, @WardenPhone, @Email, @WardenUserId, @TotalRoomsPlanned,
                     @MonthlyRent, @MessFee, @FacilitiesJson, @Established, @Notes, @Status, @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = campusId,
                Code = code,
                Name = req.Name.Trim(),
                BlockType = blockType,
                req.Floors,
                Warden = req.Warden.Trim(),
                WardenPhone = Clean(req.WardenPhone),
                Email = Clean(req.Email),
                req.WardenUserId,
                req.TotalRoomsPlanned,
                req.MonthlyRent,
                req.MessFee,
                FacilitiesJson = facilitiesJson,
                Established = Clean(req.Established) ?? DateTime.UtcNow.Year.ToString(),
                Notes = Clean(req.Notes),
                Status = status,
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetBlockInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelBlockDto> UpdateBlockAsync(HostelScope scope, long blockId, SaveHostelBlockRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var code = req.Code.Trim().ToUpperInvariant();
            var blockType = RequireInSet(req.Type, ValidBlockTypes, "Type");
            var status = RequireInSet(req.Status, ValidBlockStatuses, "Status");
            var facilitiesJson = SerializeFacilities(req.Facilities);

            var existing = await db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition(
                "SELECT block_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { BlockId = blockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (!existing.HasValue)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Hostel block not found.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_blocks
                SET campus_id=COALESCE(@CampusId, campus_id), block_code=@Code, block_name=@Name,
                    block_type=@BlockType, floors=@Floors, warden_name=@Warden, warden_phone=@WardenPhone,
                    warden_email=@Email, warden_user_id=@WardenUserId, total_rooms_planned=@TotalRoomsPlanned,
                    monthly_rent=@MonthlyRent, mess_fee=@MessFee, facilities_json=@FacilitiesJson,
                    established_year=COALESCE(@Established, established_year), notes=@Notes, status=@Status, updated_by=@ActorId
                WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new
            {
                BlockId = blockId,
                scope.CollegeId,
                CampusId = req.CampusId ?? scope.CampusId,
                Code = code,
                Name = req.Name.Trim(),
                BlockType = blockType,
                req.Floors,
                Warden = req.Warden.Trim(),
                WardenPhone = Clean(req.WardenPhone),
                Email = Clean(req.Email),
                req.WardenUserId,
                req.TotalRoomsPlanned,
                req.MonthlyRent,
                req.MessFee,
                FacilitiesJson = facilitiesJson,
                Established = Clean(req.Established),
                Notes = Clean(req.Notes),
                Status = status,
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetBlockInternalAsync(db, tx, scope.CollegeId, blockId, ct);
        }, ct);

    public Task<HostelBlockDto> UpdateBlockStatusAsync(HostelScope scope, long blockId, string status, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var normalized = RequireInSet(status, ValidBlockStatuses, "Status");
            var rows = await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_blocks SET status=@Status, updated_by=@ActorId
                WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new { BlockId = blockId, scope.CollegeId, Status = normalized, scope.ActorId }, tx, cancellationToken: ct));
            if (rows == 0)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Hostel block not found.");

            return await GetBlockInternalAsync(db, tx, scope.CollegeId, blockId, ct);
        }, ct);

    public Task DeleteBlockAsync(HostelScope scope, long blockId, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var exists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT block_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { BlockId = blockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (!exists.HasValue)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Hostel block not found.");

            var activeRooms = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM hostel_rooms WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { BlockId = blockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (activeRooms > 0)
                throw new ContractException(409, "HOSTEL_BLOCK_HAS_ROOMS", "Delete or move rooms in this block before deleting the block.");

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_blocks SET deleted_at=UTC_TIMESTAMP(), updated_by=@ActorId, status='Inactive' WHERE block_id=@BlockId AND college_id=@CollegeId",
                new { BlockId = blockId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            return true;
        }, ct);

    private static async Task<HostelBlockDto> GetBlockInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long blockId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<BlockDbRow>(new CommandDefinition("""
            SELECT b.block_id AS BlockId, b.college_id AS CollegeId, b.campus_id AS CampusId,
                   b.block_code AS Code, b.block_name AS Name, b.block_type AS Type, b.floors AS Floors,
                   b.warden_name AS Warden, b.warden_phone AS WardenPhone, b.warden_email AS Email,
                   b.warden_user_id AS WardenUserId, b.total_rooms_planned AS TotalRoomsPlanned,
                   b.monthly_rent AS MonthlyRent, b.mess_fee AS MessFee, b.facilities_json AS FacilitiesJson,
                   b.established_year AS Established, b.notes AS Notes, b.status AS Status,
                   b.created_at AS CreatedAt, b.updated_at AS UpdatedAt,
                   COUNT(DISTINCT r.room_id) AS RoomCount,
                   COALESCE(SUM(CASE WHEN bd.bed_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS BedTotal,
                   COALESCE(SUM(CASE WHEN bd.status='Occupied' THEN 1 ELSE 0 END), 0) AS BedOccupied,
                   COALESCE(SUM(CASE WHEN bd.status='Available' THEN 1 ELSE 0 END), 0) AS BedAvailable
            FROM hostel_blocks b
            LEFT JOIN hostel_rooms r ON r.block_id=b.block_id AND r.deleted_at IS NULL
            LEFT JOIN hostel_beds bd ON bd.room_id=r.room_id AND bd.deleted_at IS NULL
            WHERE b.block_id=@BlockId AND b.college_id=@CollegeId AND b.deleted_at IS NULL
            GROUP BY b.block_id
            """, new { BlockId = blockId, CollegeId = collegeId }, tx, cancellationToken: ct));

        return row is null
            ? throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Hostel block not found.")
            : MapBlock(row);
    }

    private static HostelBlockDto MapBlock(BlockDbRow r) => new()
    {
        BlockId = r.BlockId,
        CollegeId = r.CollegeId,
        CampusId = r.CampusId,
        Code = r.Code,
        Name = r.Name,
        Type = r.Type,
        Floors = r.Floors,
        Warden = r.Warden,
        WardenPhone = r.WardenPhone,
        Email = r.Email,
        WardenUserId = r.WardenUserId,
        TotalRoomsPlanned = r.TotalRoomsPlanned,
        RoomCount = r.RoomCount,
        MonthlyRent = r.MonthlyRent,
        MessFee = r.MessFee,
        Facilities = ParseFacilities(r.FacilitiesJson),
        Established = r.Established,
        Notes = r.Notes,
        Status = r.Status,
        BedTotal = r.BedTotal,
        BedOccupied = r.BedOccupied,
        BedAvailable = r.BedAvailable,
        OccupancyPercent = r.BedTotal > 0 ? (int)Math.Round((double)r.BedOccupied / r.BedTotal * 100d) : 0,
        CreatedAt = r.CreatedAt,
        UpdatedAt = r.UpdatedAt
    };

    // -------------------------------------------------------------------------
    // 3. ROOMS & BED MATRIX
    // -------------------------------------------------------------------------

    public Task<HostelPageResult<HostelRoomDto>> ListRoomsAsync(HostelScope scope, long? blockId, string? availability, string? status, string? roomType, string? acType, int? floor, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var avail = Clean(availability);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                BlockId = blockId,
                Availability = avail,
                Status = Clean(status),
                RoomType = Clean(roomType),
                AcType = Clean(acType),
                Floor = floor,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_rooms r
                JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL
                WHERE r.college_id=@CollegeId AND r.deleted_at IS NULL
                  AND (@CampusId IS NULL OR r.campus_id=@CampusId OR r.campus_id IS NULL)
                  AND (@BlockId IS NULL OR r.block_id=@BlockId)
                  AND (@Status IS NULL OR r.status=@Status)
                  AND (@RoomType IS NULL OR r.room_type=@RoomType)
                  AND (@AcType IS NULL OR r.ac_type=@AcType)
                  AND (@Floor IS NULL OR r.floor_number=@Floor)
                  AND (@Search IS NULL OR r.room_number LIKE CONCAT('%',@Search,'%')
                       OR r.room_type LIKE CONCAT('%',@Search,'%')
                       OR r.ac_type LIKE CONCAT('%',@Search,'%')
                       OR b.block_name LIKE CONCAT('%',@Search,'%')
                       OR b.block_code LIKE CONCAT('%',@Search,'%'))
                  AND (@Availability IS NULL
                       OR (@Availability='Vacant' AND EXISTS (SELECT 1 FROM hostel_beds bd WHERE bd.room_id=r.room_id AND bd.deleted_at IS NULL AND bd.status='Available'))
                       OR (@Availability='Full' AND NOT EXISTS (SELECT 1 FROM hostel_beds bd WHERE bd.room_id=r.room_id AND bd.deleted_at IS NULL AND bd.status<>'Occupied')
                           AND EXISTS (SELECT 1 FROM hostel_beds bd WHERE bd.room_id=r.room_id AND bd.deleted_at IS NULL))
                       OR (@Availability='Maintenance' AND (r.status='Maintenance' OR EXISTS (SELECT 1 FROM hostel_beds bd WHERE bd.room_id=r.room_id AND bd.deleted_at IS NULL AND bd.status='Maintenance'))))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var rooms = (await db.QueryAsync<RoomDbRow>(new CommandDefinition($"""
                SELECT r.room_id AS RoomId, r.college_id AS CollegeId, r.campus_id AS CampusId,
                       r.block_id AS BlockId, b.block_code AS BlockCode, b.block_name AS BlockName,
                       r.room_number AS Number, r.floor_number AS Floor, r.room_type AS RoomType,
                       r.ac_type AS AcType, r.monthly_fee AS Fee, r.capacity AS Capacity,
                       r.status AS Status, r.notes AS Notes
                {whereSql}
                ORDER BY b.block_code, r.floor_number, r.room_number, r.room_id
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            var items = await AttachBedsToRoomsAsync(db, null, scope.CollegeId, rooms, ct);
            return new HostelPageResult<HostelRoomDto> { Items = items, TotalCount = total, Page = p, PageSize = ps };
        }, ct);

    public Task<HostelRoomDto> GetRoomAsync(HostelScope scope, long roomId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetRoomInternalAsync(db, null, scope.CollegeId, roomId, ct), ct);

    public Task<HostelRoomDto> CreateRoomAsync(HostelScope scope, SaveHostelRoomRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var block = await db.QuerySingleOrDefaultAsync<(long BlockId, long? CampusId)>(new CommandDefinition(
                "SELECT block_id, campus_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { req.BlockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (block.BlockId == 0)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Selected hostel block not found.");

            var roomType = RequireInSet(req.RoomType, ValidRoomTypes, "RoomType");
            var acType = RequireInSet(req.AcType, ValidAcTypes, "AcType");
            var status = RequireInSet(req.Status, ValidBlockStatuses, "Status");
            var number = req.Number.Trim().ToUpperInvariant();
            var capacity = BedCapacityForRoomType(roomType);

            var roomId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_rooms
                    (college_id, campus_id, block_id, room_number, floor_number, room_type, ac_type,
                     monthly_fee, capacity, status, notes, created_by)
                VALUES
                    (@CollegeId, @CampusId, @BlockId, @Number, @Floor, @RoomType, @AcType,
                     @Fee, @Capacity, @Status, @Notes, @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = block.CampusId ?? scope.CampusId,
                req.BlockId,
                Number = number,
                req.Floor,
                RoomType = roomType,
                AcType = acType,
                req.Fee,
                Capacity = capacity,
                Status = status,
                Notes = Clean(req.Notes),
                scope.ActorId
            }, tx, cancellationToken: ct));

            var defaultBedStatus = status == "Maintenance" ? "Maintenance" : "Available";
            for (var i = 1; i <= capacity; i++)
            {
                await db.ExecuteAsync(new CommandDefinition("""
                    INSERT INTO hostel_beds (college_id, room_id, bed_code, bed_label, status, created_by)
                    VALUES (@CollegeId, @RoomId, @BedCode, @BedLabel, @Status, @ActorId)
                    """, new
                {
                    scope.CollegeId,
                    RoomId = roomId,
                    BedCode = $"{number}-B{i}",
                    BedLabel = $"Bed {i}",
                    Status = defaultBedStatus,
                    scope.ActorId
                }, tx, cancellationToken: ct));
            }

            return await GetRoomInternalAsync(db, tx, scope.CollegeId, roomId, ct);
        }, ct);

    public Task<HostelRoomDto> UpdateRoomAsync(HostelScope scope, long roomId, SaveHostelRoomRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var existing = await db.QuerySingleOrDefaultAsync<RoomDbRow>(new CommandDefinition(
                "SELECT room_id AS RoomId, block_id AS BlockId, room_number AS Number, capacity AS Capacity FROM hostel_rooms WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { RoomId = roomId, scope.CollegeId }, tx, cancellationToken: ct));
            if (existing is null)
                throw new ContractException(404, "HOSTEL_ROOM_NOT_FOUND", "Hostel room not found.");

            var blockExists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT block_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { req.BlockId, scope.CollegeId }, tx, cancellationToken: ct));
            if (!blockExists.HasValue)
                throw new ContractException(404, "HOSTEL_BLOCK_NOT_FOUND", "Selected hostel block not found.");

            var roomType = RequireInSet(req.RoomType, ValidRoomTypes, "RoomType");
            var acType = RequireInSet(req.AcType, ValidAcTypes, "AcType");
            var status = RequireInSet(req.Status, ValidBlockStatuses, "Status");
            var number = req.Number.Trim().ToUpperInvariant();
            var targetCapacity = BedCapacityForRoomType(roomType);

            var occupiedCount = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM hostel_beds WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL AND status='Occupied'",
                new { RoomId = roomId, scope.CollegeId }, tx, cancellationToken: ct));

            if (targetCapacity < occupiedCount)
                throw new ContractException(409, "HOSTEL_ROOM_OCCUPIED", $"Cannot reduce room capacity below {occupiedCount} currently occupied beds.");
            if (status != "Active" && occupiedCount > 0)
                throw new ContractException(409, "HOSTEL_ROOM_OCCUPIED", "Cannot mark a room inactive or under maintenance while beds are occupied.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_rooms
                SET block_id=@BlockId, room_number=@Number, floor_number=@Floor, room_type=@RoomType,
                    ac_type=@AcType, monthly_fee=@Fee, capacity=@Capacity, status=@Status,
                    notes=@Notes, updated_by=@ActorId
                WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new
            {
                RoomId = roomId,
                scope.CollegeId,
                req.BlockId,
                Number = number,
                req.Floor,
                RoomType = roomType,
                AcType = acType,
                req.Fee,
                Capacity = targetCapacity,
                Status = status,
                Notes = Clean(req.Notes),
                scope.ActorId
            }, tx, cancellationToken: ct));

            // Sync resident room_number if room number or block changed
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_residents
                SET block_id=@BlockId, room_number=@Number, updated_by=@ActorId
                WHERE room_id=@RoomId AND college_id=@CollegeId AND status<>'Checked Out' AND deleted_at IS NULL
                """, new { req.BlockId, Number = number, RoomId = roomId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));

            // Adjust bed rows if capacity changed
            var currentBeds = (await db.QueryAsync<(long BedId, string Status)>(new CommandDefinition(
                "SELECT bed_id, status FROM hostel_beds WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL ORDER BY bed_id",
                new { RoomId = roomId, scope.CollegeId }, tx, cancellationToken: ct))).AsList();

            if (targetCapacity > currentBeds.Count)
            {
                for (var i = currentBeds.Count + 1; i <= targetCapacity; i++)
                {
                    await db.ExecuteAsync(new CommandDefinition("""
                        INSERT INTO hostel_beds (college_id, room_id, bed_code, bed_label, status, created_by)
                        VALUES (@CollegeId, @RoomId, @BedCode, @BedLabel, @Status, @ActorId)
                        """, new
                    {
                        scope.CollegeId,
                        RoomId = roomId,
                        BedCode = $"{number}-B{i}",
                        BedLabel = $"Bed {i}",
                        Status = status == "Maintenance" ? "Maintenance" : "Available",
                        scope.ActorId
                    }, tx, cancellationToken: ct));
                }
            }
            else if (targetCapacity < currentBeds.Count)
            {
                var toRemove = currentBeds.Where(b => b.Status != "Occupied").Reverse().Take(currentBeds.Count - targetCapacity).ToList();
                foreach (var b in toRemove)
                {
                    await db.ExecuteAsync(new CommandDefinition(
                        "UPDATE hostel_beds SET deleted_at=UTC_TIMESTAMP(), updated_by=@ActorId WHERE bed_id=@BedId AND college_id=@CollegeId",
                        new { b.BedId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
                }
            }

            return await GetRoomInternalAsync(db, tx, scope.CollegeId, roomId, ct);
        }, ct);

    public Task DeleteRoomAsync(HostelScope scope, long roomId, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var exists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                "SELECT room_id FROM hostel_rooms WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { RoomId = roomId, scope.CollegeId }, tx, cancellationToken: ct));
            if (!exists.HasValue)
                throw new ContractException(404, "HOSTEL_ROOM_NOT_FOUND", "Hostel room not found.");

            var occupied = await db.ExecuteScalarAsync<int>(new CommandDefinition(
                "SELECT COUNT(*) FROM hostel_beds WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL AND status='Occupied'",
                new { RoomId = roomId, scope.CollegeId }, tx, cancellationToken: ct));
            if (occupied > 0)
                throw new ContractException(409, "HOSTEL_ROOM_OCCUPIED", "Check out or transfer residents before deleting this room.");

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_beds SET deleted_at=UTC_TIMESTAMP(), updated_by=@ActorId WHERE room_id=@RoomId AND college_id=@CollegeId AND deleted_at IS NULL",
                new { RoomId = roomId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_rooms SET deleted_at=UTC_TIMESTAMP(), status='Inactive', updated_by=@ActorId WHERE room_id=@RoomId AND college_id=@CollegeId",
                new { RoomId = roomId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
            return true;
        }, ct);

    public Task<HostelBedDto> UpdateBedStatusAsync(HostelScope scope, long bedId, string status, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var normalized = RequireInSet(status, ["Available", "Maintenance"], "Status");
            var bed = await db.QuerySingleOrDefaultAsync<HostelBedDto>(new CommandDefinition("""
                SELECT bed_id AS BedId, room_id AS RoomId, bed_code AS BedCode, bed_label AS Label, status AS Status, resident_id AS ResidentId
                FROM hostel_beds
                WHERE bed_id=@BedId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE
                """, new { BedId = bedId, scope.CollegeId }, tx, cancellationToken: ct));

            if (bed is null)
                throw new ContractException(404, "HOSTEL_BED_NOT_FOUND", "Hostel bed not found.");
            if (bed.Status == "Occupied")
                throw new ContractException(409, "HOSTEL_BED_OCCUPIED", "An occupied bed cannot be switched to Maintenance until the resident is checked out.");

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_beds SET status=@Status, updated_by=@ActorId WHERE bed_id=@BedId AND college_id=@CollegeId",
                new { Status = normalized, scope.ActorId, BedId = bedId, scope.CollegeId }, tx, cancellationToken: ct));

            return new HostelBedDto
            {
                BedId = bed.BedId,
                RoomId = bed.RoomId,
                BedCode = bed.BedCode,
                Label = bed.Label,
                Status = normalized,
                ResidentId = bed.ResidentId
            };
        }, ct);

    public Task<IReadOnlyList<AvailableHostelBedDto>> ListAvailableBedsAsync(HostelScope scope, long? blockId, string? roomType, string? acType, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var rows = await db.QueryAsync<AvailableHostelBedDto>(new CommandDefinition("""
                SELECT bd.bed_id AS BedId, r.room_id AS RoomId, b.block_id AS BlockId,
                       b.block_code AS BlockCode, b.block_name AS BlockName,
                       r.room_number AS RoomNo, bd.bed_label AS BedLabel,
                       r.room_type AS RoomType, r.ac_type AS AcType, r.monthly_fee AS MonthlyFee,
                       CONCAT(b.block_code, ' · ', r.room_number, ' · ', bd.bed_label, ' (', r.room_type, ' ', r.ac_type, ')') AS DisplayLabel
                FROM hostel_beds bd
                JOIN hostel_rooms r ON r.room_id=bd.room_id AND r.deleted_at IS NULL AND r.status='Active'
                JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL AND b.status='Active'
                WHERE bd.college_id=@CollegeId AND bd.deleted_at IS NULL AND bd.status='Available'
                  AND (@CampusId IS NULL OR b.campus_id=@CampusId OR b.campus_id IS NULL)
                  AND (@BlockId IS NULL OR b.block_id=@BlockId)
                  AND (@RoomType IS NULL OR r.room_type=@RoomType)
                  AND (@AcType IS NULL OR r.ac_type=@AcType)
                ORDER BY b.block_code, r.room_number, bd.bed_id
                """, new { scope.CollegeId, scope.CampusId, BlockId = blockId, RoomType = Clean(roomType), AcType = Clean(acType) }, cancellationToken: ct));

            return (IReadOnlyList<AvailableHostelBedDto>)rows.AsList();
        }, ct);

    private static async Task<HostelRoomDto> GetRoomInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long roomId, CancellationToken ct)
    {
        var room = await db.QuerySingleOrDefaultAsync<RoomDbRow>(new CommandDefinition("""
            SELECT r.room_id AS RoomId, r.college_id AS CollegeId, r.campus_id AS CampusId,
                   r.block_id AS BlockId, b.block_code AS BlockCode, b.block_name AS BlockName,
                   r.room_number AS Number, r.floor_number AS Floor, r.room_type AS RoomType,
                   r.ac_type AS AcType, r.monthly_fee AS Fee, r.capacity AS Capacity,
                   r.status AS Status, r.notes AS Notes
            FROM hostel_rooms r
            JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL
            WHERE r.room_id=@RoomId AND r.college_id=@CollegeId AND r.deleted_at IS NULL
            """, new { RoomId = roomId, CollegeId = collegeId }, tx, cancellationToken: ct));

        if (room is null)
            throw new ContractException(404, "HOSTEL_ROOM_NOT_FOUND", "Hostel room not found.");

        var list = await AttachBedsToRoomsAsync(db, tx, collegeId, [room], ct);
        return list[0];
    }

    private static async Task<List<HostelRoomDto>> AttachBedsToRoomsAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, List<RoomDbRow> rooms, CancellationToken ct)
    {
        if (rooms.Count == 0) return new List<HostelRoomDto>();

        var roomIds = rooms.Select(r => r.RoomId).ToArray();
        var beds = (await db.QueryAsync<HostelBedDto>(new CommandDefinition("""
            SELECT bd.bed_id AS BedId, bd.room_id AS RoomId, bd.bed_code AS BedCode, bd.bed_label AS Label,
                   bd.status AS Status, bd.resident_id AS ResidentId,
                   res.student_name AS StudentName, res.roll_no AS RollNo, res.branch_name AS Branch,
                   res.academic_year_label AS Year, res.phone AS Phone, res.guardian_name AS Guardian,
                   res.fee_status AS FeeStatus
            FROM hostel_beds bd
            LEFT JOIN hostel_residents res ON res.resident_id=bd.resident_id AND res.deleted_at IS NULL
            WHERE bd.college_id=@CollegeId AND bd.deleted_at IS NULL AND bd.room_id IN @RoomIds
            ORDER BY bd.bed_id
            """, new { CollegeId = collegeId, RoomIds = roomIds }, tx, cancellationToken: ct))).AsList();

        var bedLookup = beds.GroupBy(b => b.RoomId).ToDictionary(g => g.Key, g => (IReadOnlyList<HostelBedDto>)g.ToList());

        return rooms.Select(r =>
        {
            var roomBeds = bedLookup.GetValueOrDefault(r.RoomId) ?? Array.Empty<HostelBedDto>();
            return new HostelRoomDto
            {
                RoomId = r.RoomId,
                CollegeId = r.CollegeId,
                CampusId = r.CampusId,
                BlockId = r.BlockId,
                BlockCode = r.BlockCode,
                BlockName = r.BlockName,
                Number = r.Number,
                Floor = r.Floor,
                RoomType = r.RoomType,
                AcType = r.AcType,
                Fee = r.Fee,
                Capacity = r.Capacity,
                Status = r.Status,
                Notes = r.Notes,
                OccupiedBeds = roomBeds.Count(b => b.Status == "Occupied"),
                AvailableBeds = roomBeds.Count(b => b.Status == "Available"),
                Beds = roomBeds
            };
        }).ToList();
    }

    private sealed class BlockStatRow
    {
        public long BlockId { get; set; }
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Type { get; set; } = string.Empty;
        public string Warden { get; set; } = string.Empty;
        public string? WardenPhone { get; set; }
        public int RoomCount { get; set; }
        public int BedTotal { get; set; }
        public int BedOccupied { get; set; }
        public int BedAvailable { get; set; }
        public int BedMaintenance { get; set; }
    }

    private sealed class DashboardCountsRow
    {
        public int ActiveResidents { get; set; }
        public int PendingAllocations { get; set; }
        public int PendingOutpasses { get; set; }
        public int ActiveOutpasses { get; set; }
        public int OverdueOutpasses { get; set; }
        public int OpenComplaints { get; set; }
        public int UrgentComplaints { get; set; }
        public int VisitorsInside { get; set; }
        public decimal TotalBilled { get; set; }
        public decimal TotalPaid { get; set; }
    }

    private sealed class BlockDbRow
    {
        public long BlockId { get; set; }
        public long CollegeId { get; set; }
        public long? CampusId { get; set; }
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Type { get; set; } = string.Empty;
        public int Floors { get; set; }
        public string Warden { get; set; } = string.Empty;
        public string? WardenPhone { get; set; }
        public string? Email { get; set; }
        public long? WardenUserId { get; set; }
        public int TotalRoomsPlanned { get; set; }
        public int RoomCount { get; set; }
        public decimal MonthlyRent { get; set; }
        public decimal MessFee { get; set; }
        public string? FacilitiesJson { get; set; }
        public string? Established { get; set; }
        public string? Notes { get; set; }
        public string Status { get; set; } = string.Empty;
        public int BedTotal { get; set; }
        public int BedOccupied { get; set; }
        public int BedAvailable { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }

    private sealed class RoomDbRow
    {
        public long RoomId { get; set; }
        public long CollegeId { get; set; }
        public long? CampusId { get; set; }
        public long BlockId { get; set; }
        public string BlockCode { get; set; } = string.Empty;
        public string BlockName { get; set; } = string.Empty;
        public string Number { get; set; } = string.Empty;
        public int Floor { get; set; }
        public string RoomType { get; set; } = string.Empty;
        public string AcType { get; set; } = string.Empty;
        public decimal Fee { get; set; }
        public int Capacity { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? Notes { get; set; }
    }
}
