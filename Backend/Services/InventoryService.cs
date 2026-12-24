using BTech.CampusManagement;
using BTech.InventoryManagement;
using BTech.Repositories.Interfaces;

namespace BTech.Services;

public sealed class InventoryService(IInventoryRepository repository, IConfiguration configuration)
{
    public Task<InventoryPage<InventoryItemDto>> ListItemsAsync(HttpContext context, InventoryItemQuery query, CancellationToken ct)
        => repository.ListItemsAsync(ResolveScope(context), query, ct);

    public Task<InventoryPage<InventoryItemDto>> ListRequestableItemsAsync(HttpContext context, InventoryItemQuery query, CancellationToken ct)
    {
        query.IsActive = true;
        return repository.ListItemsAsync(ResolveWorkspace(context), query, ct);
    }

    public Task<InventoryItemDetailsDto> GetItemAsync(HttpContext context, long id, CancellationToken ct)
        => repository.GetItemAsync(ResolveScope(context), id, ct);

    public Task<InventoryItemDto> CreateItemAsync(HttpContext context, InventoryItemRequest request, CancellationToken ct)
        => repository.CreateItemAsync(ResolveScope(context), request, ct);

    public Task<InventoryItemDto> UpdateItemAsync(HttpContext context, long id, InventoryItemRequest request, CancellationToken ct)
        => repository.UpdateItemAsync(ResolveScope(context), id, request, ct);

    public Task<InventoryItemDto> SetItemStatusAsync(HttpContext context, long id, InventoryStatusRequest request, CancellationToken ct)
        => repository.SetItemStatusAsync(ResolveScope(context), id, request, ct);

    public Task<IReadOnlyList<InventoryCategoryDto>> ListCategoriesAsync(HttpContext context, CancellationToken ct)
        => repository.ListCategoriesAsync(ResolveScope(context), ct);

    public Task<InventoryCategoryDto> CreateCategoryAsync(HttpContext context, InventoryCatalogRequest request, CancellationToken ct)
        => repository.CreateCategoryAsync(ResolveScope(context), request, ct);

    public Task<IReadOnlyList<InventoryLocationDto>> ListLocationsAsync(HttpContext context, CancellationToken ct)
        => repository.ListLocationsAsync(ResolveScope(context), ct);

    public Task<InventoryLocationDto> CreateLocationAsync(HttpContext context, InventoryCatalogRequest request, CancellationToken ct)
        => repository.CreateLocationAsync(ResolveScope(context), request, ct);

    public Task<InventoryPage<InventoryMovementDto>> ListMovementsAsync(HttpContext context, InventoryMovementQuery query, CancellationToken ct)
        => repository.ListMovementsAsync(ResolveScope(context), query, ct);

    public Task<InventoryMovementReceiptDto> RecordMovementAsync(HttpContext context, InventoryMovementRequest request, CancellationToken ct)
        => repository.RecordMovementAsync(ResolveScope(context), request, ct);

    public Task<InventoryDashboardDto> GetDashboardAsync(HttpContext context, CancellationToken ct)
        => repository.GetDashboardAsync(ResolveScope(context), ct);

    public Task<InventoryIssuedSuppliesDto> ListIssuedSuppliesAsync(HttpContext context, string? location, string? search, CancellationToken ct)
        => repository.ListIssuedSuppliesAsync(ResolveWorkspace(context), location, search, ct);

    internal InventoryScope ResolveScope(HttpContext context)
    {
        if (!CollegeDataScope.IsSuper(context) &&
            (!CollegeDataScope.HasRole(context, "COLLEGE_ADMIN") || CollegeDataScope.HasRole(context, "STUDENT")))
            throw new ContractException(403, "INVENTORY_ADMIN_REQUIRED", "An inventory administrator is required.");

        return ResolveWorkspace(context);
    }

    internal InventoryScope ResolveWorkspace(HttpContext context)
    {
        var collegeId = CollegeDataScope.Resolve(context, required: true)!.Value;
        var actorId = CollegeDataScope.Actor(context);
        var campus = CampusWorkspaceScope.From(context);
        if (campus is not null && campus.CollegeId != collegeId)
            throw new ContractException(403, "CAMPUS_SCOPE_MISMATCH", "The selected campus does not belong to this college.");
        if (campus is null &&
            (context.Request.Headers.ContainsKey(CampusWorkspaceScope.Header) ||
             (configuration.GetValue<bool>("CampusWorkspace:Enabled") && !CampusWorkspaceScope.AllowsCollegeScope(context, collegeId))))
            throw new ContractException(400, "CAMPUS_REQUIRED", "Select an authorized campus and send X-Campus-Id.");

        return new InventoryScope(collegeId, campus?.CampusId ?? 0, actorId);
    }
}
