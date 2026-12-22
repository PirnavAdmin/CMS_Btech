using System.Data.Common;
using System.Text.Json;
using BTech.DTOs.LabAssistant;

namespace BTech.Repositories.Interfaces;

public interface ILabAssistantRepository
{
    Task<T> WithScopeAsync<T>(long college, long actor, Func<DbConnection, LabAssistantScope, Task<T>> action, CancellationToken ct);
    public Task<IEnumerable<LaboratoryDto>> Laboratories(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabEquipmentDto>> Equipment(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabEquipmentDto>> AdminAssignedEquipment(DbConnection db, long collegeId, long userId, IReadOnlyList<string> labNames, DbTransaction? tx = null);
    public Task<long> InsertEquipment(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<int> UpdateEquipment(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<int> DeleteEquipment(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabStockDto>> Stock(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabStockRequestDto>> StockRequests(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabMaintenanceDto>> MaintenanceRequests(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabSafetyItemDto>> SafetyItems(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<LabSafetyHistoryDto>> SafetyHistory(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<string?> CheckedSteps(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<int> DecrementStock(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<long> InsertUsage(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<long> InsertStockRequest(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<long?> LockEquipment(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<long> InsertMaintenance(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<int> MarkEquipmentDamaged(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<int> SaveProgress(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<StoredPhoto?> MaintenancePhoto(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<IEnumerable<long>> SafetyItemIds(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<long> InsertInspection(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<InspectionDetailsRow?> InspectionDetails(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<StoredPhoto?> InspectionPhoto(DbConnection db, object parameters, DbTransaction? tx = null);
    public Task<PracticalTemplate?> PracticalTemplate(DbConnection db, object parameters, DbTransaction? tx = null);
}

public sealed record LabAssistantScope(long CollegeId, long UserId, long[] RoomIds)
{
    public string RoomIdsJson => System.Text.Json.JsonSerializer.Serialize(RoomIds);
}

public sealed class PracticalTemplate
{
    public int RequiredSystems { get; set; }
    public string Materials { get; set; } = "[]";
    public string Checklist { get; set; } = "[]";
}

public sealed class StoredPhoto
{
    public string ContentType { get; set; } = string.Empty;
    public byte[] Bytes { get; set; } = [];
}

public sealed class InspectionDetailsRow
{
    public long Id { get; set; }
    public long ClassroomId { get; set; }
    public DateTime Date { get; set; }
    public long InspectorId { get; set; }
    public string Period { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string Results { get; set; } = "[]";
    public bool HasEvidence { get; set; }
}
