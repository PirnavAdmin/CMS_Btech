using System.Data.Common;
using BTech.InventoryManagement;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed partial class InventoryOperationsRepository
{
    public Task<object> Vendors(InventoryScope s, InventoryOperationsQuery q, CancellationToken ct) => Read(s, ct, () => Page(s, ct, q, """
        SELECT vendor_id AS vendorId,code,name,contact_name AS contactName,phone,email,gstin,is_active AS isActive
        FROM inventory_vendors WHERE college_id=@CollegeId AND campus_id=@CampusId
          AND (@Status IS NULL OR @Status=IF(is_active=1,'ACTIVE','INACTIVE'))
          AND (@Search IS NULL OR INSTR(name,@Search)>0 OR INSTR(code,@Search)>0)
        ORDER BY vendor_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> SaveVendor(InventoryScope s, long? id, InventoryVendorRequest r, CancellationToken ct) => Write(s, ct, async tx =>
    {
        var values = new
        {
            Id = id, Code = Required(r.Code,40,"code").ToUpperInvariant(), Name = Required(r.Name,150,"name"),
            ContactName = Text(r.ContactName,120,"contactName"), Phone = Text(r.Phone,35,"phone"),
            Email = Text(r.Email,254,"email"), Gstin = Text(r.Gstin,15,"gstin")?.ToUpperInvariant(),
        };
        if (values.Email is not null && !System.Net.Mail.MailAddress.TryCreate(values.Email, out _)) throw Invalid("Invalid email address.");
        if (values.Gstin is not null && !System.Text.RegularExpressions.Regex.IsMatch(values.Gstin, "^[0-9A-Z]{15}$"))
            throw Invalid("GSTIN must contain 15 letters or digits.");

        if (id.HasValue)
        {
            await Vendor(s, ct, id.Value, tx);
            await Database.ExecuteAsync(Cmd(s,ct,"""
                UPDATE inventory_vendors SET code=@Code,name=@Name,contact_name=@ContactName,phone=@Phone,email=@Email,gstin=@Gstin
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND vendor_id=@Id
                """,values,tx));
        }
        else
        {
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_vendors(college_id,campus_id,code,name,contact_name,phone,email,gstin,created_by)
                VALUES(@CollegeId,@CampusId,@Code,@Name,@ContactName,@Phone,@Email,@Gstin,@ActorId)
                """,values,tx));
            id=await LastId(s,ct,tx);
        }
        return await Vendor(s,ct,id.Value,tx);
    });

    public Task<object> SetVendorStatus(InventoryScope s, long id, InventoryStatusRequest r, CancellationToken ct) => Write(s,ct,async tx =>
    {
        var isActive=r.IsActive ?? throw Invalid("isActive is required.");
        await Vendor(s,ct,id,tx);
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_vendors SET is_active=@IsActive
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND vendor_id=@Id
            """,new { Id=id, IsActive=isActive },tx));
        return await Vendor(s,ct,id,tx);
    });

    private Task<object> Vendor(InventoryScope s,CancellationToken ct,long id,DbTransaction tx) => One(s,ct,"""
        SELECT vendor_id AS vendorId,code,name,contact_name AS contactName,phone,email,gstin,is_active AS isActive
        FROM inventory_vendors WHERE college_id=@CollegeId AND campus_id=@CampusId AND vendor_id=@Id FOR UPDATE
        """,new {Id=id},"vendor",tx);

    private const string AssetList = """
        SELECT a.asset_id AS assetId,a.item_id AS itemId,i.item_code AS itemCode,i.name AS itemName,
               a.location_id AS locationId,l.name AS locationName,a.asset_tag AS assetTag,a.serial_number AS serialNumber,
               a.warranty_until AS warrantyUntil,a.condition_code AS `condition`,a.asset_status AS status
        FROM inventory_assets a JOIN inventory_items i USING (college_id,campus_id,item_id)
        JOIN inventory_locations l USING (college_id,campus_id,location_id)
        """;

    public Task<object> Assets(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,$"""
        {AssetList} WHERE a.college_id=@CollegeId AND a.campus_id=@CampusId
          AND (@Status IS NULL OR a.asset_status=@Status)
          AND (@Search IS NULL OR INSTR(a.asset_tag,@Search)>0 OR INSTR(a.serial_number,@Search)>0 OR INSTR(i.name,@Search)>0)
        ORDER BY a.asset_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> GetAsset(InventoryScope s,long id,CancellationToken ct)=>Read(s,ct,()=>ReadAsset(s,ct,id));

    private Task<object> ReadAsset(InventoryScope s,CancellationToken ct,long id,DbTransaction? tx=null)=>One(s,ct,$"""
        {AssetList} WHERE a.college_id=@CollegeId AND a.campus_id=@CampusId AND a.asset_id=@Id
        """,new {Id=id},"asset",tx);

    public Task<object> SaveAsset(InventoryScope s,long? id,InventoryAssetRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var condition=Condition(r.Condition);
        var values=new
        {
            Id=id,r.ItemId,r.LocationId,AssetTag=Required(r.AssetTag,60,"assetTag").ToUpperInvariant(),
            SerialNumber=Text(r.SerialNumber,100,"serialNumber"),WarrantyUntil=r.WarrantyUntil?.ToDateTime(TimeOnly.MinValue),
            Condition=condition,Status=AvailableStatus(condition),
        };
        await RequireLocation(s,ct,r.LocationId,tx);
        if (id.HasValue)
        {
            var asset=await LockAsset(s,ct,id.Value,tx);
            if(asset.ItemId!=r.ItemId) throw Conflict("The catalog item for a serialized asset is fixed.");
            if(asset.Status!="AVAILABLE") throw Conflict("Return the asset or close maintenance before editing its register details.");
            await Database.ExecuteAsync(Cmd(s,ct,"""
                UPDATE inventory_assets SET location_id=@LocationId,asset_tag=@AssetTag,serial_number=@SerialNumber,
                    warranty_until=@WarrantyUntil,condition_code=@Condition,asset_status=@Status
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND asset_id=@Id
                """,values,tx));
        }
        else
        {
            var item=await ActiveItemType(s,ct,r.ItemId,tx);
            if(item!="ASSET") throw Invalid("Choose an active ASSET catalog item.");
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_assets(college_id,campus_id,item_id,location_id,asset_tag,serial_number,warranty_until,condition_code,asset_status,created_by)
                VALUES(@CollegeId,@CampusId,@ItemId,@LocationId,@AssetTag,@SerialNumber,@WarrantyUntil,@Condition,@Status,@ActorId)
                """,values,tx));
            id=await LastId(s,ct,tx);
        }
        return await ReadAsset(s,ct,id.Value,tx);
    });

    public Task<object> Assignments(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,"""
        SELECT x.assignment_id AS assignmentId,x.asset_id AS assetId,a.asset_tag AS assetTag,x.assigned_to AS assignedTo,
               x.employee_profile_id AS employeeProfileId,x.department_id AS departmentId,d.department_name AS departmentName,
               x.location_id AS locationId,l.name AS locationName,
               x.responsible_person AS responsiblePerson,x.handover_condition AS handoverCondition,x.notes,
               x.assigned_at AS assignedAtUtc,x.returned_at AS returnedAtUtc,x.return_condition AS returnCondition,
               x.return_notes AS returnNotes,IF(x.returned_at IS NULL,'ASSIGNED','RETURNED') AS status
        FROM inventory_asset_assignments x JOIN inventory_assets a USING(college_id,campus_id,asset_id)
        LEFT JOIN departments d ON d.department_id=x.department_id
        LEFT JOIN inventory_locations l ON l.college_id=x.college_id AND l.campus_id=x.campus_id AND l.location_id=x.location_id
        WHERE x.college_id=@CollegeId AND x.campus_id=@CampusId
          AND (@Status IS NULL OR @Status=IF(x.returned_at IS NULL,'ASSIGNED','RETURNED'))
          AND (@Search IS NULL OR INSTR(a.asset_tag,@Search)>0 OR INSTR(x.responsible_person,@Search)>0 OR INSTR(d.department_name,@Search)>0 OR INSTR(l.name,@Search)>0)
        ORDER BY x.assignment_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> EmployeeDirectory(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,"""
        SELECT ep.employee_profile_id AS employeeProfileId,u.full_name AS fullName,
               ep.department_id AS departmentId,d.department_name AS departmentName,
               ep.designation AS designation,'Active' AS employmentStatus
        FROM employee_profiles ep
        JOIN users u ON u.user_id=ep.user_id
        LEFT JOIN departments d ON d.department_id=ep.department_id AND d.college_id=u.college_id
        WHERE u.college_id=@CollegeId AND u.status=1 AND u.deleted_at IS NULL
          AND ep.status=1 AND ep.deleted_at IS NULL
          AND (@Search IS NULL OR INSTR(u.full_name,@Search)>0 OR INSTR(ep.designation,@Search)>0)
        ORDER BY u.full_name,ep.employee_profile_id LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> AssignAsset(InventoryScope s,InventoryAssignmentRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        if(!r.EmployeeProfileId.HasValue || !r.DepartmentId.HasValue || !r.LocationId.HasValue)
            throw Invalid("Choose an active staff account, department, and inventory location.");
        var employeeProfileId=await Database.QuerySingleOrDefaultAsync<long?>(Cmd(s,ct,"""
            SELECT ep.employee_profile_id FROM employee_profiles ep
            JOIN users u ON u.user_id=ep.user_id
            WHERE ep.employee_profile_id=@Id AND ep.status=1 AND ep.deleted_at IS NULL
              AND u.college_id=@CollegeId AND u.status=1 AND u.deleted_at IS NULL
            """,new {Id=r.EmployeeProfileId.Value},tx)) ?? throw Invalid("Choose an active staff account in this college.");
        var departmentId=await Database.QuerySingleOrDefaultAsync<long?>(Cmd(s,ct,"""
            SELECT department_id FROM departments WHERE department_id=@Id AND college_id=@CollegeId AND status=1 AND deleted_at IS NULL
            """,new {Id=r.DepartmentId.Value},tx)) ?? throw Invalid("Choose an active department in this college.");
        await RequireLocation(s,ct,r.LocationId.Value,tx);
        var locationName=await Database.QuerySingleOrDefaultAsync<string>(Cmd(s,ct,"""
            SELECT name FROM inventory_locations WHERE college_id=@CollegeId AND campus_id=@CampusId AND location_id=@Id
            """,new {Id=r.LocationId.Value},tx));
        var asset=await LockAsset(s,ct,r.AssetId,tx);
        if(asset.Status!="AVAILABLE") throw Conflict("Only an available asset can be assigned.");
        await Database.ExecuteAsync(Cmd(s,ct,"""
            INSERT INTO inventory_asset_assignments
              (college_id,campus_id,asset_id,employee_profile_id,department_id,location_id,assigned_to,responsible_person,handover_condition,notes,assigned_by)
            VALUES(@CollegeId,@CampusId,@AssetId,@EmployeeProfileId,@DepartmentId,@LocationId,@AssignedTo,@ResponsiblePerson,@Condition,@Notes,@ActorId)
            """,new {r.AssetId,EmployeeProfileId=employeeProfileId,DepartmentId=departmentId,LocationId=r.LocationId.Value,
                AssignedTo=Required(locationName??r.AssignedTo,150,"assignedTo"),
                ResponsiblePerson=Required(r.ResponsiblePerson,150,"responsiblePerson"),
                Condition=asset.Condition,Notes=Text(r.Notes,300,"notes")},tx));
        var id=await LastId(s,ct,tx);
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_assets SET location_id=@LocationId
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND asset_id=@AssetId
            """,new {r.AssetId,LocationId=r.LocationId.Value},tx));
        await PutAssetState(s,ct,r.AssetId,"ASSIGNED",asset.Condition,tx);
        return new {assignmentId=id,r.AssetId,status="ASSIGNED"};
    });

    public Task<object> ReturnAsset(InventoryScope s,long id,InventoryAssetReturnRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var assetId=await Database.QuerySingleOrDefaultAsync<long?>(Cmd(s,ct,"""
            SELECT asset_id FROM inventory_asset_assignments
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND assignment_id=@Id
            """,new {Id=id},tx)) ?? throw Missing("assignment");
        var asset=await LockAsset(s,ct,assetId,tx);
        var condition=Condition(r.Condition);
        var changed=await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_asset_assignments SET returned_at=UTC_TIMESTAMP(6),returned_by=@ActorId,
                return_condition=@Condition,return_notes=@Notes
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND assignment_id=@Id AND returned_at IS NULL
            """,new {Id=id,Condition=condition,Notes=Text(r.Notes,300,"notes")},tx));
        if(changed!=1 || asset.Status!="ASSIGNED") throw Conflict("The assignment is no longer active.");
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_return_requests SET status='RETURNED'
            WHERE assignment_id=@id AND status IN ('PENDING','APPROVED')
            """,new {id},tx));
        var pendingRepair=await Database.ExecuteScalarAsync<int>(Cmd(s,ct,"""
            SELECT COUNT(*) FROM inventory_maintenance_requests WHERE assignment_id=@id AND closed_at IS NULL
            """,new {id},tx));
        var assetStatus=pendingRepair>0 ? "MAINTENANCE" : AvailableStatus(condition);
        await PutAssetState(s,ct,assetId,assetStatus,condition,tx);
        return new {assignmentId=id,assetId,status="RETURNED",assetStatus};
    });

    public Task<object> Maintenance(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,"""
        SELECT m.maintenance_id AS maintenanceId,m.assignment_id AS assignmentId,m.asset_id AS assetId,
               a.asset_tag AS assetTag,i.name AS itemName,m.title,m.description,m.priority,
               m.status,m.service_provider AS serviceProvider,m.final_cost AS finalCost,m.resolution,
               m.reported_at AS reportedAtUtc,m.closed_at AS closedAtUtc,
               m.reported_by AS reportedBy,u.full_name AS reportedByName,
               (SELECT ep.designation FROM employee_profiles ep
                 WHERE ep.user_id=m.reported_by AND ep.status=1 AND ep.deleted_at IS NULL
                 ORDER BY ep.employee_profile_id DESC LIMIT 1) AS reportedByDesignation,
               x.responsible_person AS responsiblePerson,
               COALESCE(d.department_name,(SELECT ed.department_name FROM employee_profiles ep
                 JOIN departments ed ON ed.department_id=ep.department_id AND ed.college_id=m.college_id
                 WHERE ep.user_id=m.reported_by AND ep.status=1 AND ep.deleted_at IS NULL
                 ORDER BY ep.employee_profile_id DESC LIMIT 1)) AS departmentName,
               COALESCE(NULLIF(xl.name,''),NULLIF(x.assigned_to,''),al.name) AS locationName,
               IF(m.assignment_id IS NOT NULL,'EMPLOYEE','ADMIN') AS source
        FROM inventory_maintenance_requests m
        JOIN inventory_assets a USING(college_id,campus_id,asset_id)
        LEFT JOIN inventory_items i ON i.college_id=a.college_id AND i.campus_id=a.campus_id AND i.item_id=a.item_id
        LEFT JOIN inventory_locations al ON al.college_id=a.college_id AND al.campus_id=a.campus_id AND al.location_id=a.location_id
        LEFT JOIN inventory_asset_assignments x ON x.college_id=m.college_id AND x.campus_id=m.campus_id AND x.assignment_id=m.assignment_id
        LEFT JOIN departments d ON d.department_id=x.department_id AND d.college_id=x.college_id
        LEFT JOIN inventory_locations xl ON xl.college_id=x.college_id AND xl.campus_id=x.campus_id AND xl.location_id=x.location_id
        LEFT JOIN users u ON u.user_id=m.reported_by
        WHERE m.college_id=@CollegeId AND m.campus_id=@CampusId AND (@Status IS NULL OR m.status=@Status)
          AND (@Search IS NULL OR INSTR(m.title,@Search)>0 OR INSTR(a.asset_tag,@Search)>0
               OR INSTR(COALESCE(i.name,''),@Search)>0 OR INSTR(COALESCE(u.full_name,''),@Search)>0
               OR INSTR(COALESCE(d.department_name,''),@Search)>0 OR INSTR(COALESCE(xl.name,al.name,''),@Search)>0)
        ORDER BY m.maintenance_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> CreateMaintenance(InventoryScope s,InventoryMaintenanceRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var asset=await LockAsset(s,ct,r.AssetId,tx);
        if(asset.Status=="ASSIGNED") throw Conflict("Return the asset before starting maintenance.");
        await Database.ExecuteAsync(Cmd(s,ct,"""
            INSERT INTO inventory_maintenance_requests
              (college_id,campus_id,asset_id,title,description,priority,reported_by)
            VALUES(@CollegeId,@CampusId,@AssetId,@Title,@Description,@Priority,@ActorId)
            """,new {r.AssetId,Title=Required(r.Title,150,"title"),Description=Text(r.Description,600,"description"),
                Priority=Token(r.Priority,"priority","LOW","NORMAL","HIGH","URGENT")},tx));
        var id=await LastId(s,ct,tx);
        await PutAssetState(s,ct,r.AssetId,"MAINTENANCE",asset.Condition,tx);
        return new {maintenanceId=id,r.AssetId,status="OPEN"};
    });

    public Task<object> UpdateMaintenance(InventoryScope s,long id,InventoryMaintenanceUpdate r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var next=Token(r.Status,"status","IN_PROGRESS","COMPLETED","CANCELLED");
        var assetId=await Database.QuerySingleOrDefaultAsync<long?>(Cmd(s,ct,"""
            SELECT asset_id FROM inventory_maintenance_requests
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND maintenance_id=@Id
            """,new {Id=id},tx)) ?? throw Missing("maintenance request");
        var asset=await LockAsset(s,ct,assetId,tx);
        if(asset.Status=="ASSIGNED" && next!="CANCELLED") throw Conflict("Return the asset before starting maintenance.");
        var close=next is "COMPLETED" or "CANCELLED";
        var condition=next=="COMPLETED" ? Condition(r.Condition) : asset.Condition;
        var resolution=close ? Required(r.Resolution,600,"resolution") : Text(r.Resolution,600,"resolution");
        var finalCost=next=="COMPLETED" && r.FinalCost.HasValue ? Number(r.FinalCost.Value,2,true,"finalCost") : (decimal?)null;
        var changed=await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_maintenance_requests SET status=@Status,
                service_provider=COALESCE(@Provider,service_provider),final_cost=@FinalCost,resolution=@Resolution,
                closed_at=CASE WHEN @Close=1 THEN UTC_TIMESTAMP(6) ELSE NULL END,
                closed_by=CASE WHEN @Close=1 THEN @ActorId ELSE NULL END
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND maintenance_id=@Id AND closed_at IS NULL
            """,new {Id=id,Status=next,Provider=Text(r.ServiceProvider,150,"serviceProvider"),FinalCost=finalCost,Resolution=resolution,Close=close},tx));
        if(changed!=1) throw Conflict("The maintenance request is closed or was not changed.");
        if(close && asset.Status!="ASSIGNED") await PutAssetState(s,ct,assetId,AvailableStatus(condition),condition,tx);
        return new {maintenanceId=id,assetId,status=next};
    });

    private sealed class AssetState { public long ItemId { get; set; } public string Status { get; set; }=""; public string Condition { get; set; }=""; }

    private async Task<AssetState> LockAsset(InventoryScope s,CancellationToken ct,long id,DbTransaction tx)=>
        await Database.QuerySingleOrDefaultAsync<AssetState>(Cmd(s,ct,"""
            SELECT item_id AS itemId,asset_status AS status,condition_code AS `condition` FROM inventory_assets
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND asset_id=@Id FOR UPDATE
            """,new {Id=id},tx)) ?? throw Missing("asset");

    private Task<int> PutAssetState(InventoryScope s,CancellationToken ct,long id,string status,string condition,DbTransaction tx)=>
        Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_assets SET asset_status=@Status,condition_code=@Condition
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND asset_id=@Id
            """,new {Id=id,Status=status,Condition=condition},tx));

    private async Task<string> ActiveItemType(InventoryScope s,CancellationToken ct,long id,DbTransaction tx)=>
        await Database.QuerySingleOrDefaultAsync<string>(Cmd(s,ct,"""
            SELECT item_type FROM inventory_items WHERE college_id=@CollegeId AND campus_id=@CampusId AND item_id=@Id AND is_active=1 FOR UPDATE
            """,new {Id=id},tx)) ?? throw Missing("active inventory item");

    private async Task RequireLocation(InventoryScope s,CancellationToken ct,long id,DbTransaction tx)
    {
        if(await Database.ExecuteScalarAsync<int>(Cmd(s,ct,"""
            SELECT EXISTS(SELECT 1 FROM inventory_locations WHERE college_id=@CollegeId AND campus_id=@CampusId AND location_id=@Id)
            """,new {Id=id},tx))!=1) throw Missing("location");
    }
}
