using BTech.DTOs.Hostel;
using BTech.Services;
using Dapper;
using MySqlConnector;

namespace BTech.Repositories.Implementations.Hostel;

public sealed partial class HostelRepository
{
    // -------------------------------------------------------------------------
    // 4. RESIDENTS DIRECTORY
    // -------------------------------------------------------------------------

    public Task<HostelPageResult<HostelResidentDto>> ListResidentsAsync(HostelScope scope, long? blockId, string? branch, string? status, string? feeStatus, string? messPlan, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                BlockId = blockId,
                Branch = Clean(branch),
                Status = Clean(status),
                FeeStatus = Clean(feeStatus),
                MessPlan = Clean(messPlan),
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_residents res
                JOIN hostel_blocks b ON b.block_id=res.block_id AND b.deleted_at IS NULL
                WHERE res.college_id=@CollegeId AND res.deleted_at IS NULL
                  AND (@CampusId IS NULL OR res.campus_id=@CampusId OR res.campus_id IS NULL)
                  AND (@BlockId IS NULL OR res.block_id=@BlockId)
                  AND (@Branch IS NULL OR res.branch_name=@Branch)
                  AND (@Status IS NULL OR res.status=@Status)
                  AND (@FeeStatus IS NULL OR res.fee_status=@FeeStatus)
                  AND (@MessPlan IS NULL OR res.mess_plan=@MessPlan)
                  AND (@Search IS NULL OR res.student_name LIKE CONCAT('%',@Search,'%')
                       OR res.roll_no LIKE CONCAT('%',@Search,'%')
                       OR res.room_number LIKE CONCAT('%',@Search,'%')
                       OR COALESCE(res.guardian_name,'') LIKE CONCAT('%',@Search,'%')
                       OR COALESCE(res.phone,'') LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var rows = (await db.QueryAsync<HostelResidentDto>(new CommandDefinition($"""
                SELECT res.resident_id AS ResidentId, res.college_id AS CollegeId, res.campus_id AS CampusId,
                       res.student_id AS StudentId, res.roll_no AS RollNo, res.student_name AS Name,
                       res.gender AS Gender, res.branch_name AS Branch, res.academic_year_label AS Year,
                       res.phone AS Phone, res.email AS Email, res.guardian_name AS Guardian,
                       res.guardian_phone AS GuardianPhone, res.block_id AS BlockId, b.block_code AS BlockCode,
                       b.block_name AS BlockName, res.room_id AS RoomId, res.room_number AS RoomNo,
                       res.bed_id AS BedId, res.bed_label AS BedLabel, res.mess_plan AS MessPlan,
                       res.fee_status AS FeeStatus, res.check_in_date AS CheckIn,
                       res.check_out_date AS CheckOut, res.status AS Status
                {whereSql}
                ORDER BY FIELD(res.status, 'Active', 'On Outpass', 'Checked Out'), res.resident_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelPageResult<HostelResidentDto> { Items = rows, TotalCount = total, Page = p, PageSize = ps };
        }, ct);

    public Task<HostelResidentDto> GetResidentAsync(HostelScope scope, long residentId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetResidentInternalAsync(db, null, scope.CollegeId, residentId, ct), ct);

    public Task<HostelResidentDto> CreateResidentAsync(HostelScope scope, CreateHostelResidentRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var messPlan = RequireInSet(req.MessPlan, ValidMessPlans, "MessPlan");
            var rollNo = req.RollNo.Trim().ToUpperInvariant();
            var studentId = await ResolveMatchingStudentIdAsync(db, tx, scope.CollegeId, req.StudentId, rollNo, ct);

            var activeDup = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                SELECT COUNT(*) FROM hostel_residents
                WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Active','On Outpass')
                  AND (UPPER(TRIM(roll_no))=@RollNo OR (@StudentId IS NOT NULL AND student_id=@StudentId))
                """, new { scope.CollegeId, RollNo = rollNo, StudentId = studentId }, tx, cancellationToken: ct));
            if (activeDup > 0)
                throw new ContractException(409, "HOSTEL_RESIDENT_ACTIVE", "This student already has an active hostel bed assignment.");

            var bed = await LockAvailableBedAsync(db, tx, scope.CollegeId, req.BedId, ct);

            var residentId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_residents
                    (college_id, campus_id, student_id, roll_no, student_name, gender, branch_name,
                     academic_year_label, phone, email, guardian_name, guardian_phone,
                     block_id, room_id, bed_id, room_number, bed_label, mess_plan, fee_status,
                     check_in_date, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @StudentId, @RollNo, @Name, @Gender, @Branch,
                     @Year, @Phone, @Email, @Guardian, @GuardianPhone,
                     @BlockId, @RoomId, @BedId, @RoomNumber, @BedLabel, @MessPlan, 'Partial',
                     @CheckInDate, 'Active', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                CampusId = bed.CampusId ?? scope.CampusId,
                StudentId = studentId,
                RollNo = rollNo,
                Name = req.Name.Trim(),
                Gender = req.Gender.Trim(),
                Branch = Clean(req.Branch),
                Year = Clean(req.Year),
                Phone = Clean(req.Phone),
                Email = Clean(req.Email),
                Guardian = Clean(req.Guardian),
                GuardianPhone = Clean(req.GuardianPhone),
                bed.BlockId,
                bed.RoomId,
                bed.BedId,
                bed.RoomNumber,
                bed.BedLabel,
                MessPlan = messPlan,
                CheckInDate = (req.CheckInDate ?? DateTime.UtcNow).Date,
                scope.ActorId
            }, tx, cancellationToken: ct));

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_beds SET status='Occupied', resident_id=@ResidentId, updated_by=@ActorId WHERE bed_id=@BedId AND college_id=@CollegeId",
                new { ResidentId = residentId, scope.ActorId, bed.BedId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetResidentInternalAsync(db, tx, scope.CollegeId, residentId, ct);
        }, ct);

    public Task<HostelResidentDto> UpdateResidentAsync(HostelScope scope, long residentId, UpdateHostelResidentRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var messPlan = RequireInSet(req.MessPlan, ValidMessPlans, "MessPlan");
            var rows = await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_residents
                SET student_name=@Name, branch_name=@Branch, academic_year_label=@Year,
                    phone=@Phone, email=@Email, guardian_name=@Guardian, guardian_phone=@GuardianPhone,
                    mess_plan=@MessPlan, updated_by=@ActorId
                WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL
                """, new
            {
                ResidentId = residentId,
                scope.CollegeId,
                Name = req.Name.Trim(),
                Branch = Clean(req.Branch),
                Year = Clean(req.Year),
                Phone = Clean(req.Phone),
                Email = Clean(req.Email),
                Guardian = Clean(req.Guardian),
                GuardianPhone = Clean(req.GuardianPhone),
                MessPlan = messPlan,
                scope.ActorId
            }, tx, cancellationToken: ct));

            if (rows == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Hostel resident not found.");

            return await GetResidentInternalAsync(db, tx, scope.CollegeId, residentId, ct);
        }, ct);

    public Task<HostelResidentDto> CheckOutResidentAsync(HostelScope scope, long residentId, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var res = await db.QuerySingleOrDefaultAsync<(long ResidentId, long? BedId, string Status)>(new CommandDefinition(
                "SELECT resident_id, bed_id, status FROM hostel_residents WHERE resident_id=@ResidentId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { ResidentId = residentId, scope.CollegeId }, tx, cancellationToken: ct));

            if (res.ResidentId == 0)
                throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Hostel resident not found.");
            if (res.Status == "Checked Out")
                throw new ContractException(409, "HOSTEL_ALREADY_CHECKED_OUT", "Resident is already checked out.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_residents
                SET status='Checked Out', check_out_date=CURDATE(), updated_by=@ActorId
                WHERE resident_id=@ResidentId AND college_id=@CollegeId
                """, new { ResidentId = residentId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));

            if (res.BedId.HasValue)
            {
                await db.ExecuteAsync(new CommandDefinition("""
                    UPDATE hostel_beds
                    SET status='Available', resident_id=NULL, updated_by=@ActorId
                    WHERE bed_id=@BedId AND college_id=@CollegeId AND resident_id=@ResidentId
                    """, new { res.BedId, scope.CollegeId, ResidentId = residentId, scope.ActorId }, tx, cancellationToken: ct));
            }

            return await GetResidentInternalAsync(db, tx, scope.CollegeId, residentId, ct);
        }, ct);

    private static async Task<HostelResidentDto> GetResidentInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long residentId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelResidentDto>(new CommandDefinition("""
            SELECT res.resident_id AS ResidentId, res.college_id AS CollegeId, res.campus_id AS CampusId,
                   res.student_id AS StudentId, res.roll_no AS RollNo, res.student_name AS Name,
                   res.gender AS Gender, res.branch_name AS Branch, res.academic_year_label AS Year,
                   res.phone AS Phone, res.email AS Email, res.guardian_name AS Guardian,
                   res.guardian_phone AS GuardianPhone, res.block_id AS BlockId, b.block_code AS BlockCode,
                   b.block_name AS BlockName, res.room_id AS RoomId, res.room_number AS RoomNo,
                   res.bed_id AS BedId, res.bed_label AS BedLabel, res.mess_plan AS MessPlan,
                   res.fee_status AS FeeStatus, res.check_in_date AS CheckIn,
                   res.check_out_date AS CheckOut, res.status AS Status
            FROM hostel_residents res
            JOIN hostel_blocks b ON b.block_id=res.block_id AND b.deleted_at IS NULL
            WHERE res.resident_id=@ResidentId AND res.college_id=@CollegeId AND res.deleted_at IS NULL
            """, new { ResidentId = residentId, CollegeId = collegeId }, tx, cancellationToken: ct));

        return row is null
            ? throw new ContractException(404, "HOSTEL_RESIDENT_NOT_FOUND", "Hostel resident not found.")
            : row;
    }

    private static async Task<LockedBedInfo> LockAvailableBedAsync(MySqlConnection db, MySqlTransaction tx, long collegeId, long bedId, CancellationToken ct)
    {
        var bed = await db.QuerySingleOrDefaultAsync<LockedBedInfo>(new CommandDefinition("""
            SELECT bd.bed_id AS BedId, bd.status AS BedStatus, r.room_id AS RoomId, r.room_number AS RoomNumber,
                   r.status AS RoomStatus, b.block_id AS BlockId, b.campus_id AS CampusId, b.status AS BlockStatus,
                   bd.bed_label AS BedLabel
            FROM hostel_beds bd
            JOIN hostel_rooms r ON r.room_id=bd.room_id AND r.deleted_at IS NULL
            JOIN hostel_blocks b ON b.block_id=r.block_id AND b.deleted_at IS NULL
            WHERE bd.bed_id=@BedId AND bd.college_id=@CollegeId AND bd.deleted_at IS NULL
            FOR UPDATE
            """, new { BedId = bedId, CollegeId = collegeId }, tx, cancellationToken: ct));

        if (bed is null)
            throw new ContractException(404, "HOSTEL_BED_NOT_FOUND", "Selected hostel bed not found.");
        if (bed.BlockStatus != "Active")
            throw new ContractException(409, "HOSTEL_BLOCK_INACTIVE", "The selected hostel block is not active.");
        if (bed.RoomStatus != "Active")
            throw new ContractException(409, "HOSTEL_ROOM_INACTIVE", "The selected hostel room is not active.");
        if (bed.BedStatus != "Available")
            throw new ContractException(409, "HOSTEL_BED_UNAVAILABLE", $"Selected bed is currently '{bed.BedStatus}' and cannot be assigned.");

        return bed;
    }

    // -------------------------------------------------------------------------
    // 5. ROOM ALLOCATIONS
    // -------------------------------------------------------------------------

    public Task<HostelAllocationListResult> ListAllocationsAsync(HostelScope scope, string? status, string? requestType, long? preferredBlockId, string? search, int page, int pageSize, CancellationToken ct)
        => WithConnectionAsync(scope, async db =>
        {
            var (p, ps, offset) = NormalizePage(page, pageSize);
            var args = new
            {
                scope.CollegeId,
                scope.CampusId,
                Status = Clean(status),
                RequestType = Clean(requestType),
                PreferredBlockId = preferredBlockId,
                Search = Clean(search),
                Limit = ps,
                Offset = offset
            };

            const string whereSql = """
                FROM hostel_allocations a
                LEFT JOIN hostel_blocks b ON b.block_id=a.preferred_block_id AND b.deleted_at IS NULL
                WHERE a.college_id=@CollegeId AND a.deleted_at IS NULL
                  AND (@CampusId IS NULL OR a.campus_id=@CampusId OR a.campus_id IS NULL)
                  AND (@Status IS NULL OR a.status=@Status)
                  AND (@RequestType IS NULL OR a.request_type=@RequestType)
                  AND (@PreferredBlockId IS NULL OR a.preferred_block_id=@PreferredBlockId)
                  AND (@Search IS NULL OR a.student_name LIKE CONCAT('%',@Search,'%')
                       OR a.roll_no LIKE CONCAT('%',@Search,'%')
                       OR a.request_code LIKE CONCAT('%',@Search,'%'))
                """;

            var total = await db.ExecuteScalarAsync<int>(new CommandDefinition($"SELECT COUNT(*) {whereSql}", args, cancellationToken: ct));

            var counts = await db.QuerySingleAsync<(int Pending, int Approved, int Rejected)>(new CommandDefinition("""
                SELECT
                    COALESCE(SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Approved' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END), 0)
                FROM hostel_allocations
                WHERE college_id=@CollegeId AND deleted_at IS NULL
                """, new { scope.CollegeId }, cancellationToken: ct));

            var items = (await db.QueryAsync<HostelAllocationDto>(new CommandDefinition($"""
                SELECT a.allocation_id AS AllocationId, a.request_code AS RequestCode,
                       a.student_id AS StudentId, a.resident_id AS ResidentId,
                       a.student_name AS StudentName, a.roll_no AS RollNo, a.gender AS Gender,
                       a.branch_name AS Branch, a.academic_year_label AS Year,
                       a.phone AS Phone, a.email AS Email, a.guardian_name AS Guardian,
                       a.guardian_phone AS GuardianPhone, a.request_type AS RequestType,
                       a.preferred_block_id AS PreferredBlockId, b.block_name AS PreferredBlockName,
                       a.preferred_type AS PreferredType, a.submitted_on AS SubmittedOn,
                       a.reason AS Reason, a.status AS Status,
                       a.assigned_room_id AS AssignedRoomId, a.assigned_bed_id AS AssignedBedId,
                       a.assigned_room_label AS AssignedRoom, a.decision_notes AS Notes
                {whereSql}
                ORDER BY FIELD(a.status,'Pending','Approved','Rejected'), a.submitted_on DESC, a.allocation_id DESC
                LIMIT @Limit OFFSET @Offset
                """, args, cancellationToken: ct))).AsList();

            return new HostelAllocationListResult
            {
                Items = items,
                TotalCount = total,
                Page = p,
                PageSize = ps,
                PendingCount = counts.Pending,
                ApprovedCount = counts.Approved,
                RejectedCount = counts.Rejected
            };
        }, ct);

    public Task<HostelAllocationDto> GetAllocationAsync(HostelScope scope, long allocationId, CancellationToken ct)
        => WithConnectionAsync(scope, async db => await GetAllocationInternalAsync(db, null, scope.CollegeId, allocationId, ct), ct);

    public Task<HostelAllocationDto> CreateAllocationAsync(HostelScope scope, CreateHostelAllocationRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var reqType = RequireInSet(req.RequestType, ["New Allocation", "Room Transfer"], "RequestType");
            var rollNo = req.RollNo.Trim().ToUpperInvariant();
            var studentId = await ResolveMatchingStudentIdAsync(db, tx, scope.CollegeId, req.StudentId, rollNo, ct);

            if (req.PreferredBlockId is > 0)
            {
                var blkExists = await db.ExecuteScalarAsync<long?>(new CommandDefinition(
                    "SELECT block_id FROM hostel_blocks WHERE block_id=@BlockId AND college_id=@CollegeId AND deleted_at IS NULL",
                    new { BlockId = req.PreferredBlockId.Value, scope.CollegeId }, tx, cancellationToken: ct));
                if (!blkExists.HasValue)
                    throw new ContractException(400, "HOSTEL_BLOCK_NOT_FOUND", "Preferred block does not exist in this college.");
            }

            var residentId = req.ResidentId;
            if (reqType == "Room Transfer" && !residentId.HasValue)
            {
                residentId = await db.ExecuteScalarAsync<long?>(new CommandDefinition("""
                    SELECT resident_id FROM hostel_residents
                    WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Active','On Outpass')
                      AND (UPPER(TRIM(roll_no))=@RollNo OR (@StudentId IS NOT NULL AND student_id=@StudentId))
                    LIMIT 1
                    """, new { scope.CollegeId, RollNo = rollNo, StudentId = studentId }, tx, cancellationToken: ct));
                if (!residentId.HasValue)
                    throw new ContractException(400, "HOSTEL_RESIDENT_NOT_FOUND", "Room Transfer requires an active hostel resident.");
            }

            var code = await NextCodeAsync(db, tx, "hostel_allocations", "request_code", "ALC", scope.CollegeId, ct);
            var id = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                INSERT INTO hostel_allocations
                    (college_id, campus_id, request_code, student_id, resident_id, student_name, roll_no,
                     gender, branch_name, academic_year_label, phone, email, guardian_name, guardian_phone,
                     request_type, preferred_block_id, preferred_type, submitted_on, reason, status, created_by)
                VALUES
                    (@CollegeId, @CampusId, @Code, @StudentId, @ResidentId, @StudentName, @RollNo,
                     @Gender, @Branch, @Year, @Phone, @Email, @Guardian, @GuardianPhone,
                     @RequestType, @PreferredBlockId, @PreferredType, CURDATE(), @Reason, 'Pending', @ActorId);
                SELECT LAST_INSERT_ID();
                """, new
            {
                scope.CollegeId,
                scope.CampusId,
                Code = code,
                StudentId = studentId,
                ResidentId = residentId,
                StudentName = req.StudentName.Trim(),
                RollNo = rollNo,
                Gender = req.Gender.Trim(),
                Branch = Clean(req.Branch),
                Year = Clean(req.Year),
                Phone = Clean(req.Phone),
                Email = Clean(req.Email),
                Guardian = Clean(req.Guardian),
                GuardianPhone = Clean(req.GuardianPhone),
                RequestType = reqType,
                req.PreferredBlockId,
                PreferredType = Clean(req.PreferredType),
                Reason = req.Reason.Trim(),
                scope.ActorId
            }, tx, cancellationToken: ct));

            return await GetAllocationInternalAsync(db, tx, scope.CollegeId, id, ct);
        }, ct);

    public Task<HostelAllocationDto> ApproveAllocationAsync(HostelScope scope, long allocationId, ApproveHostelAllocationRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var alloc = await db.QuerySingleOrDefaultAsync<AllocationLockRow>(new CommandDefinition("""
                SELECT allocation_id AS AllocationId, student_id AS StudentId, resident_id AS ResidentId,
                       student_name AS StudentName, roll_no AS RollNo, gender AS Gender,
                       branch_name AS Branch, academic_year_label AS Year, phone AS Phone,
                       email AS Email, guardian_name AS Guardian, guardian_phone AS GuardianPhone,
                       request_type AS RequestType, status AS Status
                FROM hostel_allocations
                WHERE allocation_id=@AllocationId AND college_id=@CollegeId AND deleted_at IS NULL
                FOR UPDATE
                """, new { AllocationId = allocationId, scope.CollegeId }, tx, cancellationToken: ct));

            if (alloc is null)
                throw new ContractException(404, "HOSTEL_ALLOCATION_NOT_FOUND", "Allocation request not found.");
            if (alloc.Status != "Pending")
                throw new ContractException(409, "HOSTEL_ALLOCATION_PROCESSED", $"Allocation request is already '{alloc.Status}'.");

            var bed = await LockAvailableBedAsync(db, tx, scope.CollegeId, req.BedId, ct);
            var messPlan = string.IsNullOrWhiteSpace(req.MessPlan) ? "Veg" : RequireInSet(req.MessPlan, ValidMessPlans, "MessPlan");
            long targetResidentId;

            if (alloc.RequestType == "New Allocation")
            {
                var activeDup = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
                    SELECT COUNT(*) FROM hostel_residents
                    WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Active','On Outpass')
                      AND (UPPER(TRIM(roll_no))=@RollNo OR (@StudentId IS NOT NULL AND student_id=@StudentId))
                    """, new { scope.CollegeId, RollNo = alloc.RollNo.Trim().ToUpperInvariant(), alloc.StudentId }, tx, cancellationToken: ct));
                if (activeDup > 0)
                    throw new ContractException(409, "HOSTEL_RESIDENT_ACTIVE", "Student already has an active room allocation.");

                targetResidentId = await db.ExecuteScalarAsync<long>(new CommandDefinition("""
                    INSERT INTO hostel_residents
                        (college_id, campus_id, student_id, roll_no, student_name, gender, branch_name,
                         academic_year_label, phone, email, guardian_name, guardian_phone,
                         block_id, room_id, bed_id, room_number, bed_label, mess_plan, fee_status,
                         check_in_date, status, created_by)
                    VALUES
                        (@CollegeId, @CampusId, @StudentId, @RollNo, @Name, @Gender, @Branch,
                         @Year, @Phone, @Email, @Guardian, @GuardianPhone,
                         @BlockId, @RoomId, @BedId, @RoomNumber, @BedLabel, @MessPlan, 'Partial',
                         CURDATE(), 'Active', @ActorId);
                    SELECT LAST_INSERT_ID();
                    """, new
                {
                    scope.CollegeId,
                    CampusId = bed.CampusId ?? scope.CampusId,
                    alloc.StudentId,
                    RollNo = alloc.RollNo.Trim().ToUpperInvariant(),
                    Name = alloc.StudentName,
                    alloc.Gender,
                    alloc.Branch,
                    alloc.Year,
                    alloc.Phone,
                    alloc.Email,
                    alloc.Guardian,
                    alloc.GuardianPhone,
                    bed.BlockId,
                    bed.RoomId,
                    bed.BedId,
                    bed.RoomNumber,
                    bed.BedLabel,
                    MessPlan = messPlan,
                    scope.ActorId
                }, tx, cancellationToken: ct));
            }
            else
            {
                var currentRes = await db.QuerySingleOrDefaultAsync<(long ResidentId, long? OldBedId)>(new CommandDefinition("""
                    SELECT resident_id, bed_id FROM hostel_residents
                    WHERE college_id=@CollegeId AND deleted_at IS NULL AND status IN ('Active','On Outpass')
                      AND ((@ResidentId IS NOT NULL AND resident_id=@ResidentId) OR UPPER(TRIM(roll_no))=@RollNo)
                    ORDER BY resident_id DESC LIMIT 1 FOR UPDATE
                    """, new { scope.CollegeId, alloc.ResidentId, RollNo = alloc.RollNo.Trim().ToUpperInvariant() }, tx, cancellationToken: ct));

                if (currentRes.ResidentId == 0)
                    throw new ContractException(409, "HOSTEL_RESIDENT_NOT_FOUND", "No active resident found to transfer.");

                targetResidentId = currentRes.ResidentId;
                if (currentRes.OldBedId.HasValue)
                {
                    await db.ExecuteAsync(new CommandDefinition("""
                        UPDATE hostel_beds SET status='Available', resident_id=NULL, updated_by=@ActorId
                        WHERE bed_id=@OldBedId AND college_id=@CollegeId
                        """, new { currentRes.OldBedId, scope.CollegeId, scope.ActorId }, tx, cancellationToken: ct));
                }

                await db.ExecuteAsync(new CommandDefinition("""
                    UPDATE hostel_residents
                    SET block_id=@BlockId, room_id=@RoomId, bed_id=@BedId, room_number=@RoomNumber,
                        bed_label=@BedLabel, updated_by=@ActorId
                    WHERE resident_id=@ResidentId AND college_id=@CollegeId
                    """, new
                {
                    bed.BlockId,
                    bed.RoomId,
                    bed.BedId,
                    bed.RoomNumber,
                    bed.BedLabel,
                    ResidentId = targetResidentId,
                    scope.CollegeId,
                    scope.ActorId
                }, tx, cancellationToken: ct));
            }

            await db.ExecuteAsync(new CommandDefinition(
                "UPDATE hostel_beds SET status='Occupied', resident_id=@ResidentId, updated_by=@ActorId WHERE bed_id=@BedId AND college_id=@CollegeId",
                new { ResidentId = targetResidentId, scope.ActorId, bed.BedId, scope.CollegeId }, tx, cancellationToken: ct));

            var assignedLabel = $"{bed.RoomNumber} · {bed.BedLabel}";
            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_allocations
                SET status='Approved', resident_id=@ResidentId, assigned_room_id=@RoomId,
                    assigned_bed_id=@BedId, assigned_room_label=@AssignedLabel,
                    decision_notes=@Notes, decided_at=UTC_TIMESTAMP(), decided_by=@ActorId, updated_by=@ActorId
                WHERE allocation_id=@AllocationId AND college_id=@CollegeId
                """, new
            {
                ResidentId = targetResidentId,
                bed.RoomId,
                bed.BedId,
                AssignedLabel = assignedLabel,
                Notes = Clean(req.Notes),
                scope.ActorId,
                AllocationId = allocationId,
                scope.CollegeId
            }, tx, cancellationToken: ct));

            return await GetAllocationInternalAsync(db, tx, scope.CollegeId, allocationId, ct);
        }, ct);

    public Task<HostelAllocationDto> RejectAllocationAsync(HostelScope scope, long allocationId, RejectHostelAllocationRequest req, CancellationToken ct)
        => WithTransactionAsync(scope, async (db, tx) =>
        {
            var status = await db.ExecuteScalarAsync<string?>(new CommandDefinition(
                "SELECT status FROM hostel_allocations WHERE allocation_id=@AllocationId AND college_id=@CollegeId AND deleted_at IS NULL FOR UPDATE",
                new { AllocationId = allocationId, scope.CollegeId }, tx, cancellationToken: ct));
            if (status is null)
                throw new ContractException(404, "HOSTEL_ALLOCATION_NOT_FOUND", "Allocation request not found.");
            if (status != "Pending")
                throw new ContractException(409, "HOSTEL_ALLOCATION_PROCESSED", $"Allocation request is already '{status}'.");

            await db.ExecuteAsync(new CommandDefinition("""
                UPDATE hostel_allocations
                SET status='Rejected', decision_notes=@Notes, decided_at=UTC_TIMESTAMP(), decided_by=@ActorId, updated_by=@ActorId
                WHERE allocation_id=@AllocationId AND college_id=@CollegeId
                """, new { Notes = Clean(req.Notes), scope.ActorId, AllocationId = allocationId, scope.CollegeId }, tx, cancellationToken: ct));

            return await GetAllocationInternalAsync(db, tx, scope.CollegeId, allocationId, ct);
        }, ct);

    private static async Task<HostelAllocationDto> GetAllocationInternalAsync(MySqlConnection db, MySqlTransaction? tx, long collegeId, long allocationId, CancellationToken ct)
    {
        var row = await db.QuerySingleOrDefaultAsync<HostelAllocationDto>(new CommandDefinition("""
            SELECT a.allocation_id AS AllocationId, a.request_code AS RequestCode,
                   a.student_id AS StudentId, a.resident_id AS ResidentId,
                   a.student_name AS StudentName, a.roll_no AS RollNo, a.gender AS Gender,
                   a.branch_name AS Branch, a.academic_year_label AS Year,
                   a.phone AS Phone, a.email AS Email, a.guardian_name AS Guardian,
                   a.guardian_phone AS GuardianPhone, a.request_type AS RequestType,
                   a.preferred_block_id AS PreferredBlockId, b.block_name AS PreferredBlockName,
                   a.preferred_type AS PreferredType, a.submitted_on AS SubmittedOn,
                   a.reason AS Reason, a.status AS Status,
                   a.assigned_room_id AS AssignedRoomId, a.assigned_bed_id AS AssignedBedId,
                   a.assigned_room_label AS AssignedRoom, a.decision_notes AS Notes
            FROM hostel_allocations a
            LEFT JOIN hostel_blocks b ON b.block_id=a.preferred_block_id AND b.deleted_at IS NULL
            WHERE a.allocation_id=@AllocationId AND a.college_id=@CollegeId AND a.deleted_at IS NULL
            """, new { AllocationId = allocationId, CollegeId = collegeId }, tx, cancellationToken: ct));

        return row is null
            ? throw new ContractException(404, "HOSTEL_ALLOCATION_NOT_FOUND", "Allocation request not found.")
            : row;
    }

    private sealed class LockedBedInfo
    {
        public long BedId { get; set; }
        public string BedStatus { get; set; } = string.Empty;
        public long RoomId { get; set; }
        public string RoomNumber { get; set; } = string.Empty;
        public string RoomStatus { get; set; } = string.Empty;
        public long BlockId { get; set; }
        public long? CampusId { get; set; }
        public string BlockStatus { get; set; } = string.Empty;
        public string BedLabel { get; set; } = string.Empty;
    }

    private sealed class AllocationLockRow
    {
        public long AllocationId { get; set; }
        public long? StudentId { get; set; }
        public long? ResidentId { get; set; }
        public string StudentName { get; set; } = string.Empty;
        public string RollNo { get; set; } = string.Empty;
        public string Gender { get; set; } = string.Empty;
        public string? Branch { get; set; }
        public string? Year { get; set; }
        public string? Phone { get; set; }
        public string? Email { get; set; }
        public string? Guardian { get; set; }
        public string? GuardianPhone { get; set; }
        public string RequestType { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
    }
}
