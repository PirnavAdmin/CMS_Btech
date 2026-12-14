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
