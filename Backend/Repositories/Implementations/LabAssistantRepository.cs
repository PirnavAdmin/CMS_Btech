using BTech.DTOs.LabAssistant;
using System.Data.Common;
using BTech.Repositories.Interfaces;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class LabAssistantRepository(BTech.MultiTenancy.ITenantConnectionFactory tenantConnections) : ILabAssistantRepository
{
    public async Task<T> WithScopeAsync<T>(
    long college,
    long actor,
    Func<DbConnection, LabAssistantScope, Task<T>> action,
    CancellationToken ct)
    {
        await using var db = tenantConnections.CreateConnection();
        await db.OpenAsync(ct);

        Console.WriteLine($"LAB DB SOURCE: {db.DataSource}");
        Console.WriteLine($"LAB DB NAME: {db.Database}");
        Console.WriteLine($"LAB INPUT: College={college}, Actor={actor}");

        var rooms = await AssignedRooms(db, new { college, actor });

        Console.WriteLine(
            $"LAB DEBUG: College={college}, Actor={actor}, Rooms={string.Join(",", rooms)}");

        return await action(
            db,
            new LabAssistantScope(college, actor, rooms.ToArray()));
    }

    private Task<IEnumerable<long>> AssignedRooms(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<long>(new CommandDefinition("CALL sp_lab_assigned_rooms(@college, @actor)", parameters, tx));

    public Task<IEnumerable<LaboratoryDto>> Laboratories(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LaboratoryDto>(new CommandDefinition("CALL sp_lab_laboratories(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<LabEquipmentDto>> Equipment(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabEquipmentDto>(new CommandDefinition("CALL sp_lab_equipment(@CollegeId, @RoomIdsJson)", parameters, tx));

    public async Task<IEnumerable<LabEquipmentDto>> AdminAssignedEquipment(DbConnection db, long collegeId, long userId, IReadOnlyList<string> labNames, DbTransaction? tx = null)
    {
        var names = labNames.Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        try
        {
            return await db.QueryAsync<LabEquipmentDto>(new CommandDefinition("""
                SELECT a.asset_id AS id,
                       a.asset_tag AS assetCode,
                       i.name AS name,
                       '' AS brand,
                       '' AS model,
                       a.serial_number AS serial,
                       CAST(1 AS UNSIGNED) AS quantity,
                       COALESCE(l.name, aa.assigned_to, '') AS location,
                       CASE a.condition_code
                           WHEN 'GOOD' THEN 'Good'
                           WHEN 'FAIR' THEN 'Fair'
                           WHEN 'NEEDS_SERVICE' THEN 'Needs Service'
                           WHEN 'DAMAGED' THEN 'Damaged'
                           ELSE a.condition_code
                       END AS `condition`,
                       CASE a.asset_status
                           WHEN 'MAINTENANCE' THEN 'Under Maintenance'
                           WHEN 'ASSIGNED' THEN 'In Use'
                           ELSE 'Available'
                       END AS availability,
                       'Admin' AS source,
                       aa.assignment_id AS assignmentId
                FROM inventory_asset_assignments aa
                JOIN inventory_assets a
                  ON a.college_id = aa.college_id AND a.campus_id = aa.campus_id AND a.asset_id = aa.asset_id
                JOIN inventory_items i
                  ON i.college_id = a.college_id AND i.campus_id = a.campus_id AND i.item_id = a.item_id
                LEFT JOIN inventory_locations l
                  ON l.college_id = aa.college_id AND l.campus_id = aa.campus_id AND l.location_id = COALESCE(aa.location_id, a.location_id)
                LEFT JOIN employee_profiles ep
                  ON ep.employee_profile_id = aa.employee_profile_id AND ep.deleted_at IS NULL
                WHERE aa.college_id = @CollegeId
                  AND aa.returned_at IS NULL
                  AND (
                    ep.user_id = @UserId
                    OR (@HasLabNames = 1 AND (l.name IN @LabNames OR aa.assigned_to IN @LabNames))
                  )
                ORDER BY aa.assignment_id DESC
                """, new { CollegeId = collegeId, UserId = userId, HasLabNames = names.Length > 0 ? 1 : 0, LabNames = names.Length > 0 ? names : new[] { "__none__" } }, tx));
        }
        catch (MySqlConnector.MySqlException)
        {
            return Array.Empty<LabEquipmentDto>();
        }
    }
    public async Task<long> InsertEquipment(DbConnection db, object parameters, DbTransaction? tx = null)
    {
        var inserted = await db.ExecuteAsync(new CommandDefinition("""
            INSERT INTO lab_equipment
                (college_id, classroom_id, asset_code, name, brand, model, serial, quantity, condition_label, availability)
            SELECT @CollegeId, c.classroom_id, @AssetCode, @Name, @Brand, @Model, @Serial, @Quantity, @Condition, @Availability
            FROM classrooms c
            WHERE c.classroom_id = @ClassroomId AND c.college_id = @CollegeId AND c.deleted_at IS NULL
              AND JSON_CONTAINS(@RoomIdsJson, CAST(c.classroom_id AS CHAR))
            """, parameters, tx));
        if (inserted == 0) return 0;
        return await db.ExecuteScalarAsync<long>(new CommandDefinition("SELECT LAST_INSERT_ID()", transaction: tx));
    }

    public Task<int> UpdateEquipment(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteAsync(new CommandDefinition(
            "UPDATE lab_equipment SET asset_code=@AssetCode, name=@Name, brand=@Brand, model=@Model, serial=@Serial, quantity=@Quantity, condition_label=@Condition, availability=@Availability " +
            "WHERE id=@Id AND college_id=@CollegeId AND classroom_id=@ClassroomId",
            parameters, tx));

    public Task<int> DeleteEquipment(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteAsync(new CommandDefinition(
            "DELETE FROM lab_equipment WHERE id=@Id AND college_id=@CollegeId AND classroom_id=@ClassroomId",
            parameters, tx));

    public Task<IEnumerable<LabStockDto>> Stock(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabStockDto>(new CommandDefinition("CALL sp_lab_stock(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<LabStockRequestDto>> StockRequests(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabStockRequestDto>(new CommandDefinition("CALL sp_lab_stock_requests(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<LabMaintenanceDto>> MaintenanceRequests(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabMaintenanceDto>(new CommandDefinition("CALL sp_lab_maintenance_requests(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<LabSafetyItemDto>> SafetyItems(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabSafetyItemDto>(new CommandDefinition("CALL sp_lab_safety_items(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<LabSafetyHistoryDto>> SafetyHistory(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<LabSafetyHistoryDto>(new CommandDefinition("CALL sp_lab_safety_history(@CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<string?> CheckedSteps(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<string>(new CommandDefinition("CALL sp_lab_checked_steps(@CollegeId, @ClassroomId, @TimetableEntryId, @sessionDate)", parameters, tx));

    public Task<int> DecrementStock(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteScalarAsync<int>(new CommandDefinition("CALL sp_lab_decrement_stock(@Quantity, @id, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<long> InsertUsage(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteScalarAsync<long>(new CommandDefinition("CALL sp_lab_insert_usage(@id, @UserId, @Quantity)", parameters, tx));

    public Task<long> InsertStockRequest(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteScalarAsync<long>(new CommandDefinition("CALL sp_lab_insert_stock_request(@UserId, @Quantity, @reason, @id, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<long?> LockEquipment(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<long?>(new CommandDefinition("CALL sp_lab_lock_equipment(@EquipmentId, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<long> InsertMaintenance(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteScalarAsync<long>(new CommandDefinition("CALL sp_lab_insert_maintenance(@EquipmentId, @UserId, @Priority, @description, @imageType, @imageData)", parameters, tx));

    public Task<int> MarkEquipmentDamaged(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteAsync(new CommandDefinition("CALL sp_lab_mark_equipment_damaged(@EquipmentId)", parameters, tx));

    public Task<int> SaveProgress(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteAsync(new CommandDefinition("CALL sp_lab_save_progress(@CollegeId, @ClassroomId, @id, @date, @steps, @UserId)", parameters, tx));

    public Task<StoredPhoto?> MaintenancePhoto(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<StoredPhoto>(new CommandDefinition("CALL sp_lab_maintenance_photo(@id, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<IEnumerable<long>> SafetyItemIds(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QueryAsync<long>(new CommandDefinition("CALL sp_lab_safety_item_ids(@CollegeId, @ClassroomId)", parameters, tx));

    public Task<long> InsertInspection(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.ExecuteScalarAsync<long>(new CommandDefinition("CALL sp_lab_insert_inspection(@CollegeId, @ClassroomId, @UserId, @Period, @status, @results, @imageType, @imageData)", parameters, tx));

    public Task<InspectionDetailsRow?> InspectionDetails(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<InspectionDetailsRow>(new CommandDefinition("CALL sp_lab_inspection_details(@id, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<StoredPhoto?> InspectionPhoto(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<StoredPhoto>(new CommandDefinition("CALL sp_lab_inspection_photo(@id, @CollegeId, @RoomIdsJson)", parameters, tx));

    public Task<PracticalTemplate?> PracticalTemplate(DbConnection db, object parameters, DbTransaction? tx = null) =>
        db.QuerySingleOrDefaultAsync<PracticalTemplate>(new CommandDefinition("CALL sp_lab_practical_template(@CollegeId, @ClassroomId, @SubjectId)", parameters, tx));
}
