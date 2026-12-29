namespace BTech.InventoryManagement;

public sealed record InventoryCatalogRequest(string? Code, string? Name);

public sealed record InventoryItemRequest(
    string? ItemCode,
    string? Name,
    string? ItemType,
    long CategoryId,
    string? Unit,
    decimal ReorderLevel,
    string? Description);

public sealed record InventoryStatusRequest(bool? IsActive);

public sealed record InventoryMovementRequest(
    Guid RequestId,
    long ItemId,
    string? MovementType,
    decimal Quantity,
    long? FromLocationId,
    long? ToLocationId,
    string? ReferenceNumber,
    string? Remarks);

public sealed class InventoryItemQuery
{
    public string? Search { get; set; }
    public long? CategoryId { get; set; }
    public long? LocationId { get; set; }
    public bool? IsActive { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public sealed class InventoryMovementQuery
{
    public long? ItemId { get; set; }
    public long? LocationId { get; set; }
    public string? MovementType { get; set; }
    public DateTime? FromUtc { get; set; }
    public DateTime? ToUtc { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
}

public sealed record InventoryResponse<T>(bool Success, T Data);

public sealed record InventoryScope(long CollegeId, long CampusId, long ActorId);

public sealed record InventoryPage<T>(
    IReadOnlyList<T> Items, int Page, int PageSize, bool HasNext);

public sealed class InventoryCategoryDto
{
    public long CategoryId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
}

public sealed class InventoryLocationDto
{
    public long LocationId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
}

public sealed class InventoryItemDto
{
    public long ItemId { get; set; }
    public string ItemCode { get; set; } = "";
    public string Name { get; set; } = "";
    public string ItemType { get; set; } = "";
    public long CategoryId { get; set; }
    public string CategoryName { get; set; } = "";
    public string Unit { get; set; } = "";
    public decimal ReorderLevel { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; }
    public decimal? TotalStock { get; set; }
}

public sealed class InventoryBalanceDto
{
    public long LocationId { get; set; }
    public string LocationName { get; set; } = "";
    public decimal Quantity { get; set; }
}

public sealed class InventoryMovementDto
{
    private DateTime _createdAtUtc;

    public long MovementId { get; set; }
    public Guid RequestId { get; set; }
    public long ItemId { get; set; }
    public string? ItemCode { get; set; }
    public string? ItemName { get; set; }
    public string MovementType { get; set; } = "";
    public decimal Quantity { get; set; }
    public long? FromLocationId { get; set; }
    public long? ToLocationId { get; set; }
    public string? ReferenceNumber { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAtUtc
    {
        get => _createdAtUtc;
        set => _createdAtUtc = DateTime.SpecifyKind(value, DateTimeKind.Utc);
    }
    public long CreatedBy { get; set; }
}

public sealed record InventoryItemDetailsDto(
    InventoryItemDto Item,
    IReadOnlyList<InventoryBalanceDto> Locations,
    IReadOnlyList<InventoryMovementDto> RecentMovements);

public sealed record InventoryMovementReceiptDto(long MovementId, string RequestId, bool Replayed);

public sealed class InventoryDashboardDto
{
    public long TotalItems { get; set; }
    public long OutOfStock { get; set; }
    public long LowStock { get; set; }
}

public sealed class InventoryIssuedSupplyBalanceDto
{
    public long ItemId { get; set; }
    public string ItemCode { get; set; } = "";
    public string ItemName { get; set; } = "";
    public string CategoryName { get; set; } = "";
    public string Unit { get; set; } = "";
    public long LocationId { get; set; }
    public string LocationName { get; set; } = "";
    public decimal Quantity { get; set; }
}

public sealed class InventoryIssuedSupplyMovementDto
{
    private DateTime _createdAtUtc;

    public long MovementId { get; set; }
    public long ItemId { get; set; }
    public string ItemCode { get; set; } = "";
    public string ItemName { get; set; } = "";
    public string Unit { get; set; } = "";
    public string MovementType { get; set; } = "";
    public decimal Quantity { get; set; }
    public string? FromLocationName { get; set; }
    public string? ToLocationName { get; set; }
    public string? ReferenceNumber { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAtUtc
    {
        get => _createdAtUtc;
        set => _createdAtUtc = DateTime.SpecifyKind(value, DateTimeKind.Utc);
    }
}

public sealed record InventoryIssuedSuppliesDto(
    IReadOnlyList<InventoryLocationDto> Locations,
    IReadOnlyList<InventoryIssuedSupplyBalanceDto> Balances,
    IReadOnlyList<InventoryIssuedSupplyMovementDto> Movements);
