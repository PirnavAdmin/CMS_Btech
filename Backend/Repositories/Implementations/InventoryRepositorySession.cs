using System.Data;
using System.Data.Common;
using BTech.InventoryManagement;
using BTech.Services;
using Dapper;

namespace BTech.Repositories.Implementations;

internal sealed class InventoryRepositorySession(
    DbConnection db, long collegeId, long campusId, long actorId, CancellationToken ct)
{
    private const string ItemColumns = """
        i.item_id AS itemId, i.item_code AS itemCode, i.name AS name, i.item_type AS itemType,
        i.category_id AS categoryId, c.name AS categoryName, i.unit AS unit,
        i.reorder_level AS reorderLevel, i.description AS description, i.is_active AS isActive
        """;

    private const string ItemJoin = """
        FROM inventory_items i
        JOIN inventory_categories c ON c.college_id=i.college_id AND c.campus_id=i.campus_id AND c.category_id=i.category_id
        """;

    private const string MovementColumns = """
        m.movement_id AS movementId, m.request_id AS requestId, m.item_id AS itemId,
        m.movement_type AS movementType, m.quantity AS quantity, m.from_location_id AS fromLocationId,
        m.to_location_id AS toLocationId, m.reference_number AS referenceNumber, m.remarks AS remarks,
        m.created_at AS createdAtUtc, m.created_by AS createdBy
        """;

    public async Task<InventoryPage<InventoryItemDto>> ListItems(InventoryItemQuery query)
    {
        var (limit, offset) = Page(query.Page, query.PageSize);
        PositiveId(query.CategoryId, "categoryId");
        PositiveId(query.LocationId, "locationId");
        var search = OptionalText(query.Search, 150, "search");
        var rows = (await db.QueryAsync<InventoryItemDto>(Command($"""
            SELECT {ItemColumns},
                COALESCE((SELECT SUM(b.quantity) FROM inventory_stock_balances b
                WHERE b.college_id=i.college_id AND b.campus_id=i.campus_id AND b.item_id=i.item_id),0) AS totalStock
            {ItemJoin}
            WHERE i.college_id=@CollegeId AND i.campus_id=@CampusId
              AND (@CategoryId IS NULL OR i.category_id=@CategoryId)
              AND (@IsActive IS NULL OR i.is_active=@IsActive)
              AND (@Search IS NULL OR INSTR(i.name,@Search)>0 OR INSTR(i.item_code,@Search)>0)
              AND (@LocationId IS NULL OR EXISTS (
                SELECT 1 FROM inventory_stock_balances b
                WHERE b.college_id=i.college_id AND b.campus_id=i.campus_id AND b.item_id=i.item_id
                  AND b.location_id=@LocationId AND b.quantity>0))
            ORDER BY i.item_id DESC LIMIT @Limit OFFSET @Offset
            """, new { query.CategoryId, query.LocationId, query.IsActive, Search = search, Limit = limit, Offset = offset }))).ToArray();
        return PageResult(rows, query.Page, query.PageSize);
    }

    public async Task<InventoryItemDetailsDto> GetItemDetails(long id)
    {
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var item = await ReadItem(id, tx);
        var locations = (await db.QueryAsync<InventoryBalanceDto>(Command("""
            SELECT b.location_id AS locationId, l.name AS locationName, b.quantity AS quantity
            FROM inventory_stock_balances b
            JOIN inventory_locations l ON l.college_id=b.college_id AND l.campus_id=b.campus_id AND l.location_id=b.location_id
            WHERE b.college_id=@CollegeId AND b.campus_id=@CampusId AND b.item_id=@Id
            ORDER BY l.name, b.location_id
            """, new { Id = id }, tx))).AsList();
        var recentMovements = (await db.QueryAsync<InventoryMovementDto>(Command($"""
            SELECT {MovementColumns} FROM inventory_stock_movements m
            WHERE m.college_id=@CollegeId AND m.campus_id=@CampusId AND m.item_id=@Id
            ORDER BY m.movement_id DESC LIMIT 10
            """, new { Id = id }, tx))).AsList();
        await tx.CommitAsync(ct);
        item.TotalStock = locations.Sum(location => location.Quantity);
        return new InventoryItemDetailsDto(item, locations, recentMovements);
    }

    public async Task<InventoryItemDto> CreateItem(InventoryItemRequest request)
    {
        var item = NormalizeItem(request);
        await RequireCategory(item.CategoryId);
        await db.ExecuteAsync(Command("""
            INSERT INTO inventory_items
            (college_id,campus_id,item_code,name,item_type,category_id,unit,reorder_level,description,created_by,updated_by)
            VALUES (@CollegeId,@CampusId,@Code,@Name,@Type,@CategoryId,@Unit,@ReorderLevel,@Description,@ActorId,@ActorId)
            """, item));
        return await ReadItem(await db.ExecuteScalarAsync<long>(Command("SELECT LAST_INSERT_ID()")));
    }

    public async Task<InventoryItemDto> UpdateItem(long id, InventoryItemRequest request)
    {
        var item = NormalizeItem(request);
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var current = await LockItem(id, tx);
        await RequireCategory(item.CategoryId, tx);
        if (current.ItemType != item.Type || !string.Equals(current.Unit, item.Unit, StringComparison.OrdinalIgnoreCase))
        {
            var hasHistory = await db.ExecuteScalarAsync<int>(Command("""
                SELECT EXISTS(SELECT 1 FROM inventory_stock_movements
                    WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id)
                """, new { Id = id }, tx));
            if (hasHistory == 1)
                throw new ContractException(409, "INVENTORY_HISTORY_EXISTS", "An item's type and unit are fixed after its first stock movement.");
        }

        var args = new DynamicParameters(item);
        args.Add("Id", id);
        await db.ExecuteAsync(Command("""
            UPDATE inventory_items SET item_code=@Code,name=@Name,item_type=@Type,category_id=@CategoryId,
                unit=@Unit,reorder_level=@ReorderLevel,description=@Description,updated_by=@ActorId
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id
            """, args, tx));
        var saved = await ReadItem(id, tx);
        await tx.CommitAsync(ct);
        return saved;
    }

    public async Task<InventoryItemDto> SetItemStatus(long id, InventoryStatusRequest request)
    {
        var isActive = request.IsActive ?? throw BadInput("isActive is required.");
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await LockItem(id, tx);
        if (!isActive)
        {
            var hasStock = await db.ExecuteScalarAsync<int>(Command("""
                SELECT EXISTS(SELECT 1 FROM inventory_stock_balances
                    WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id AND quantity>0)
                """, new { Id = id }, tx));
            if (hasStock == 1)
                throw new ContractException(409, "INVENTORY_STOCK_REMAINS", "Clear the remaining stock before deactivating the item.");
        }

        await db.ExecuteAsync(Command("""
            UPDATE inventory_items SET is_active=@IsActive,updated_by=@ActorId
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id
            """, new { Id = id, IsActive = isActive }, tx));
        var saved = await ReadItem(id, tx);
        await tx.CommitAsync(ct);
        return saved;
    }

    public async Task<IReadOnlyList<InventoryCategoryDto>> ListCategories() => (await db.QueryAsync<InventoryCategoryDto>(Command("""
        SELECT category_id AS categoryId, code AS code, name AS name
        FROM inventory_categories WHERE college_id=@CollegeId AND campus_id=@CampusId ORDER BY name,category_id
        """))).AsList();

    public async Task<IReadOnlyList<InventoryLocationDto>> ListLocations() => (await db.QueryAsync<InventoryLocationDto>(Command("""
        SELECT location_id AS locationId, code AS code, name AS name
        FROM inventory_locations WHERE college_id=@CollegeId AND campus_id=@CampusId ORDER BY name,location_id
        """))).AsList();

    public async Task<InventoryCategoryDto> CreateCategory(InventoryCatalogRequest request)
    {
        var code = RequiredText(request.Code, 40, "code").ToUpperInvariant();
        var name = RequiredText(request.Name, 120, "name");
        await db.ExecuteAsync(Command("""
            INSERT INTO inventory_categories (college_id,campus_id,code,name,created_by)
            VALUES (@CollegeId,@CampusId,@Code,@Name,@ActorId)
            """, new { Code = code, Name = name }));
        var id = await db.ExecuteScalarAsync<long>(Command("SELECT LAST_INSERT_ID()"));
        return new InventoryCategoryDto { CategoryId = id, Code = code, Name = name };
    }

    public async Task<InventoryLocationDto> CreateLocation(InventoryCatalogRequest request)
    {
        var code = RequiredText(request.Code, 40, "code").ToUpperInvariant();
        var name = RequiredText(request.Name, 120, "name");
        await db.ExecuteAsync(Command("""
            INSERT INTO inventory_locations (college_id,campus_id,code,name,created_by)
            VALUES (@CollegeId,@CampusId,@Code,@Name,@ActorId)
            """, new { Code = code, Name = name }));
        var id = await db.ExecuteScalarAsync<long>(Command("SELECT LAST_INSERT_ID()"));
        return new InventoryLocationDto { LocationId = id, Code = code, Name = name };
    }

    public async Task<InventoryPage<InventoryMovementDto>> ListMovements(InventoryMovementQuery query)
    {
        var (limit, offset) = Page(query.Page, query.PageSize);
        PositiveId(query.ItemId, "itemId");
        PositiveId(query.LocationId, "locationId");
        var type = query.MovementType is null ? null : NormalizeMovementType(query.MovementType);
        var from = Utc(query.FromUtc);
        var to = Utc(query.ToUtc);
        if (from.HasValue && to.HasValue && from.Value >= to.Value)
            throw BadInput("fromUtc must be earlier than toUtc.");
        var rows = (await db.QueryAsync<InventoryMovementDto>(Command($"""
            SELECT {MovementColumns}, i.item_code AS itemCode, i.name AS itemName
            FROM inventory_stock_movements m
            JOIN inventory_items i ON i.college_id=m.college_id AND i.campus_id=m.campus_id AND i.item_id=m.item_id
            WHERE m.college_id=@CollegeId AND m.campus_id=@CampusId
              AND (@ItemId IS NULL OR m.item_id=@ItemId)
              AND (@LocationId IS NULL OR m.from_location_id=@LocationId OR m.to_location_id=@LocationId)
              AND (@MovementType IS NULL OR m.movement_type=@MovementType)
              AND (@FromUtc IS NULL OR m.created_at>=@FromUtc)
              AND (@ToUtc IS NULL OR m.created_at<@ToUtc)
            ORDER BY m.movement_id DESC LIMIT @Limit OFFSET @Offset
            """, new
            {
                query.ItemId, query.LocationId, MovementType = type, FromUtc = from, ToUtc = to,
                Limit = limit, Offset = offset
            }))).ToArray();
        return PageResult(rows, query.Page, query.PageSize);
    }

    public async Task<InventoryMovementReceiptDto> RecordMovement(InventoryMovementRequest request)
    {
        if (request.RequestId == Guid.Empty) throw BadInput("requestId is required and must be a non-empty GUID.");
        if (request.ItemId <= 0) throw BadInput("itemId must be a positive integer.");
        var type = NormalizeMovementType(request.MovementType);
        var quantity = Quantity(request.Quantity, false, "quantity");
        var from = PositiveId(request.FromLocationId, "fromLocationId");
        var to = PositiveId(request.ToLocationId, "toLocationId");
        var reference = OptionalText(request.ReferenceNumber, 80, "referenceNumber");
        var remarks = OptionalText(request.Remarks, 300, "remarks");
        ValidateDirection(type, from, to, remarks);
        var requestId = request.RequestId.ToString("D");

        // Lock the scoped item before checking stock. All writes for this item share this lock.
        await using var tx = await db.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        var item = await LockItem(request.ItemId, tx);
        var previous = await db.QuerySingleOrDefaultAsync<InventoryMovementDto>(Command($"""
            SELECT {MovementColumns} FROM inventory_stock_movements m
            WHERE m.college_id=@CollegeId AND m.campus_id=@CampusId AND m.request_id=@RequestId
            """, new { RequestId = requestId }, tx));
        if (previous is not null)
        {
            if (previous.ItemId != request.ItemId || previous.MovementType != type || previous.Quantity != quantity ||
                previous.FromLocationId != from || previous.ToLocationId != to ||
                previous.ReferenceNumber != reference || previous.Remarks != remarks || previous.CreatedBy != actorId)
                throw new ContractException(409, "INVENTORY_REQUEST_REUSED", "This requestId belongs to a different stock movement.");
            await tx.CommitAsync(ct);
            return new InventoryMovementReceiptDto(previous.MovementId, requestId, true);
        }

        if (!item.IsActive) throw new ContractException(409, "INVENTORY_ITEM_INACTIVE", "The item is inactive.");
        if (item.ItemType == "ASSET" && quantity != decimal.Truncate(quantity))
            throw BadInput("Asset movements require a whole-number quantity.");

        if (from.HasValue) await RequireLocation(from.Value, tx);
        if (to.HasValue) await RequireLocation(to.Value, tx);
        if (from.HasValue)
        {
            var deducted = await db.ExecuteAsync(Command("""
                UPDATE inventory_stock_balances SET quantity=quantity-@Quantity
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@ItemId
                  AND location_id=@LocationId AND quantity>=@Quantity
                """, new { request.ItemId, LocationId = from, Quantity = quantity }, tx));
            if (deducted != 1)
                throw new ContractException(409, "INVENTORY_INSUFFICIENT_STOCK", "The selected source does not have enough stock.");
        }

        if (to.HasValue)
        {
            await db.ExecuteAsync(Command("""
                INSERT INTO inventory_stock_balances (college_id,campus_id,item_id,location_id,quantity)
                VALUES (@CollegeId,@CampusId,@ItemId,@LocationId,@Quantity)
                ON DUPLICATE KEY UPDATE quantity=quantity+@Quantity
                """, new { request.ItemId, LocationId = to, Quantity = quantity }, tx));
        }

        await db.ExecuteAsync(Command("""
            INSERT INTO inventory_stock_movements
            (college_id,campus_id,item_id,request_id,movement_type,quantity,from_location_id,to_location_id,reference_number,remarks,created_by)
            VALUES (@CollegeId,@CampusId,@ItemId,@RequestId,@MovementType,@Quantity,@FromLocationId,@ToLocationId,@ReferenceNumber,@Remarks,@ActorId)
            """, new
            {
                request.ItemId, RequestId = requestId, MovementType = type, Quantity = quantity,
                FromLocationId = from, ToLocationId = to, ReferenceNumber = reference, Remarks = remarks
            }, tx));
        var id = await db.ExecuteScalarAsync<long>(Command("SELECT LAST_INSERT_ID()", transaction: tx));
        await tx.CommitAsync(ct);
        return new InventoryMovementReceiptDto(id, requestId, false);
    }

    public Task<InventoryDashboardDto> DashboardSummary() => db.QuerySingleAsync<InventoryDashboardDto>(Command("""
        SELECT COUNT(*) AS totalItems,
            COALESCE(SUM(CASE WHEN balance.totalStock=0 THEN 1 ELSE 0 END),0) AS outOfStock,
            COALESCE(SUM(CASE WHEN balance.totalStock>0 AND balance.totalStock<=balance.reorderLevel THEN 1 ELSE 0 END),0) AS lowStock
        FROM (
            SELECT i.reorder_level AS reorderLevel,
                COALESCE((SELECT SUM(b.quantity) FROM inventory_stock_balances b
                    WHERE b.college_id=i.college_id AND b.campus_id=i.campus_id AND b.item_id=i.item_id),0) AS totalStock
            FROM inventory_items i
            WHERE i.college_id=@CollegeId AND i.campus_id=@CampusId AND i.is_active=1 AND i.item_type='CONSUMABLE'
        ) balance
        """));

    public async Task<InventoryIssuedSuppliesDto> ListIssuedSupplies(string? location, string? search)
    {
        var locFilter = OptionalText(location, 120, "location");
        var searchFilter = OptionalText(search, 120, "search");
        var locations = await ListLocations();
        var balances = (await db.QueryAsync<InventoryIssuedSupplyBalanceDto>(Command("""
            SELECT b.item_id AS itemId, i.item_code AS itemCode, i.name AS itemName,
                   c.name AS categoryName, i.unit AS unit,
                   b.location_id AS locationId, l.name AS locationName, b.quantity AS quantity
            FROM inventory_stock_balances b
            JOIN inventory_items i ON i.college_id=b.college_id AND i.campus_id=b.campus_id AND i.item_id=b.item_id
            JOIN inventory_categories c ON c.college_id=i.college_id AND c.campus_id=i.campus_id AND c.category_id=i.category_id
            JOIN inventory_locations l ON l.college_id=b.college_id AND l.campus_id=b.campus_id AND l.location_id=b.location_id
            WHERE b.college_id=@CollegeId AND b.campus_id=@CampusId
              AND i.is_active=1 AND i.item_type='CONSUMABLE' AND b.quantity>0
              AND (@Location IS NULL OR INSTR(LOWER(l.name), LOWER(@Location))>0 OR INSTR(LOWER(l.code), LOWER(@Location))>0)
              AND (@Search IS NULL OR INSTR(LOWER(i.name), LOWER(@Search))>0 OR INSTR(LOWER(i.item_code), LOWER(@Search))>0 OR INSTR(LOWER(c.name), LOWER(@Search))>0)
            ORDER BY l.name, i.name
            LIMIT 200
            """, new { Location = locFilter, Search = searchFilter }))).AsList();

        var movements = (await db.QueryAsync<InventoryIssuedSupplyMovementDto>(Command("""
            SELECT m.movement_id AS movementId, m.item_id AS itemId,
                   i.item_code AS itemCode, i.name AS itemName, i.unit AS unit,
                   m.movement_type AS movementType, m.quantity AS quantity,
                   lf.name AS fromLocationName, lt.name AS toLocationName,
                   m.reference_number AS referenceNumber, m.remarks AS remarks,
                   m.created_at AS createdAtUtc
            FROM inventory_stock_movements m
            JOIN inventory_items i ON i.college_id=m.college_id AND i.campus_id=m.campus_id AND i.item_id=m.item_id
            LEFT JOIN inventory_locations lf ON lf.college_id=m.college_id AND lf.campus_id=m.campus_id AND lf.location_id=m.from_location_id
            LEFT JOIN inventory_locations lt ON lt.college_id=m.college_id AND lt.campus_id=m.campus_id AND lt.location_id=m.to_location_id
            WHERE m.college_id=@CollegeId AND m.campus_id=@CampusId
              AND i.item_type='CONSUMABLE' AND m.movement_type IN ('TRANSFER','ISSUE')
              AND (@Location IS NULL
                   OR INSTR(LOWER(COALESCE(lt.name,'')), LOWER(@Location))>0
                   OR INSTR(LOWER(COALESCE(lt.code,'')), LOWER(@Location))>0
                   OR INSTR(LOWER(COALESCE(m.remarks,'')), LOWER(@Location))>0)
              AND (@Search IS NULL
                   OR INSTR(LOWER(i.name), LOWER(@Search))>0
                   OR INSTR(LOWER(i.item_code), LOWER(@Search))>0
                   OR INSTR(LOWER(COALESCE(m.reference_number,'')), LOWER(@Search))>0
                   OR INSTR(LOWER(COALESCE(m.remarks,'')), LOWER(@Search))>0)
            ORDER BY m.movement_id DESC
            LIMIT 200
            """, new { Location = locFilter, Search = searchFilter }))).AsList();

        return new InventoryIssuedSuppliesDto(locations, balances, movements);
    }

    private async Task<InventoryItemDto> ReadItem(long id, DbTransaction? tx = null)
    {
        var item = await db.QuerySingleOrDefaultAsync<InventoryItemDto>(Command($"""
            SELECT {ItemColumns} {ItemJoin}
            WHERE i.college_id=@CollegeId AND i.campus_id=@CampusId AND i.item_id=@Id
            """, new { Id = id }, tx));
        return item ?? throw Missing("item");
    }

    private async Task<LockedItem> LockItem(long id, DbTransaction tx)
        => await db.QuerySingleOrDefaultAsync<LockedItem>(Command("""
            SELECT item_type AS itemType, unit AS unit, is_active AS isActive
            FROM inventory_items WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id
            FOR UPDATE
            """, new { Id = id }, tx)) ?? throw Missing("item");

    private async Task RequireCategory(long id, DbTransaction? tx = null)
    {
        if (await db.ExecuteScalarAsync<int>(Command("""
            SELECT EXISTS(SELECT 1 FROM inventory_categories
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND category_id=@Id)
            """, new { Id = id }, tx)) != 1) throw Missing("category");
    }

    private async Task RequireLocation(long id, DbTransaction tx)
    {
        if (await db.ExecuteScalarAsync<int>(Command("""
            SELECT EXISTS(SELECT 1 FROM inventory_locations
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND location_id=@Id)
            """, new { Id = id }, tx)) != 1) throw Missing("location");
    }

    private CommandDefinition Command(string sql, object? args = null, DbTransaction? transaction = null)
    {
        var parameters = new DynamicParameters(args);
        parameters.Add("CollegeId", collegeId);
        parameters.Add("CampusId", campusId);
        parameters.Add("ActorId", actorId);
        return new CommandDefinition(sql, parameters, transaction, cancellationToken: ct);
    }

    private static (int Limit, long Offset) Page(int page, int pageSize)
    {
        if (page < 1 || pageSize is < 1 or > 100) throw BadInput("page must be positive and pageSize must be between 1 and 100.");
        return (pageSize + 1, ((long)page - 1) * pageSize);
    }

    private static InventoryPage<T> PageResult<T>(T[] rows, int page, int pageSize)
        => new(rows.Take(pageSize).ToArray(), page, pageSize, rows.Length > pageSize);

    private static NormalizedItem NormalizeItem(InventoryItemRequest request)
    {
        var type = RequiredText(request.ItemType, 20, "itemType").ToUpperInvariant();
        if (type is not ("ASSET" or "CONSUMABLE")) throw BadInput("itemType must be ASSET or CONSUMABLE.");
        if (request.CategoryId <= 0) throw BadInput("categoryId must be a positive integer.");
        return new NormalizedItem(
            RequiredText(request.ItemCode, 40, "itemCode").ToUpperInvariant(),
            RequiredText(request.Name, 150, "name"),
            type, request.CategoryId,
            RequiredText(request.Unit, 30, "unit"),
            Quantity(request.ReorderLevel, true, "reorderLevel"),
            OptionalText(request.Description, 500, "description"));
    }

    private static string NormalizeMovementType(string? value)
    {
        var type = RequiredText(value, 20, "movementType").ToUpperInvariant();
        if (type is not ("RECEIVE" or "ISSUE" or "RETURN" or "TRANSFER" or "ADJUSTMENT"))
            throw BadInput("movementType must be RECEIVE, ISSUE, RETURN, TRANSFER, or ADJUSTMENT.");
        return type;
    }

    private static void ValidateDirection(string type, long? from, long? to, string? remarks)
    {
        var valid = type switch
        {
            "RECEIVE" or "RETURN" => from is null && to.HasValue,
            "ISSUE" => from.HasValue && to is null,
            "TRANSFER" => from.HasValue && to.HasValue && from != to,
            "ADJUSTMENT" => from.HasValue != to.HasValue && remarks is not null,
            _ => false
        };
        if (!valid)
            throw BadInput("Use a destination for RECEIVE/RETURN, a source for ISSUE, two different locations for TRANSFER, or one location and remarks for ADJUSTMENT.");
    }

    private static decimal Quantity(decimal value, bool allowZero, string name)
    {
        if (value < 0 || (!allowZero && value == 0) || value > 999999999999999.999m || decimal.Round(value, 3) != value)
            throw BadInput($"{name} is out of range or has more than three decimal places.");
        return value;
    }

    private static long? PositiveId(long? value, string name)
        => value is <= 0 ? throw BadInput($"{name} must be a positive integer.") : value;

    private static DateTime? Utc(DateTime? value) => value?.Kind switch
    {
        DateTimeKind.Local => value.Value.ToUniversalTime(),
        DateTimeKind.Unspecified => DateTime.SpecifyKind(value.Value, DateTimeKind.Utc),
        _ => value
    };

    private static string RequiredText(string? value, int maxLength, string name)
        => OptionalText(value, maxLength, name) ?? throw BadInput($"{name} is required.");

    private static string? OptionalText(string? value, int maxLength, string name)
    {
        var clean = value?.Trim();
        if (string.IsNullOrEmpty(clean)) return null;
        if (clean.Length > maxLength) throw BadInput($"{name} must be at most {maxLength} characters.");
        return clean;
    }

    private static ContractException BadInput(string message) => new(400, "INVENTORY_INVALID_INPUT", message);
    private static ContractException Missing(string record) => new(404, "INVENTORY_NOT_FOUND", $"The inventory {record} was not found.");

    private sealed record NormalizedItem(string Code, string Name, string Type, long CategoryId, string Unit, decimal ReorderLevel, string? Description);

    private sealed class LockedItem
    {
        public string ItemType { get; set; } = "";
        public string Unit { get; set; } = "";
        public bool IsActive { get; set; }
    }

}
