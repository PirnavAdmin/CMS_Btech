using BTech.DTOs.LabAssistant;

namespace BTech.Services.Interfaces;

public interface ILabAssistantService
{
    Task<LabWorkspaceDto> WorkspaceAsync(long collegeId, long userId, DateTime date, int days, CancellationToken ct);
    Task<LabSavedDto> CreateEquipmentAsync(long collegeId, long userId, EquipmentInput input, CancellationToken ct);
    Task<LabSavedDto> UpdateEquipmentAsync(long collegeId, long userId, long id, EquipmentInput input, CancellationToken ct);
    Task<LabSavedDto> DeleteEquipmentAsync(long collegeId, long userId, long id, CancellationToken ct);
    Task<LabUsageDto> StockUseAsync(long collegeId, long userId, long id, QuantityInput input, CancellationToken ct);
    Task<LabSavedDto> StockRequestAsync(long collegeId, long userId, long id, StockRequestInput input, CancellationToken ct);
    Task<LabSavedDto> MaintenanceAsync(long collegeId, long userId, MaintenanceInput input, CancellationToken ct);
    Task<LabChecklistDto> PracticalAsync(long collegeId, long userId, long id, PracticalInput input, CancellationToken ct);
    Task<LabPhoto> MaintenancePhotoAsync(long collegeId, long userId, long id, CancellationToken ct);
    Task<LabSavedDto> InspectionAsync(long collegeId, long userId, InspectionInput input, CancellationToken ct);
    Task<LabInspectionDetailsDto> InspectionDetailsAsync(long collegeId, long userId, long id, CancellationToken ct);
    Task<LabPhoto> InspectionPhotoAsync(long collegeId, long userId, long id, CancellationToken ct);
}
