using BTech.InventoryManagement;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed partial class InventoryOperationsRepository
{
    private const string OwnedAssignment = """
        FROM inventory_asset_assignments x
        JOIN inventory_assets a USING(college_id,campus_id,asset_id)
        LEFT JOIN inventory_items i ON i.item_id=a.item_id AND i.college_id=x.college_id AND i.campus_id=x.campus_id
        LEFT JOIN inventory_locations l ON l.location_id=COALESCE(x.location_id,a.location_id)
          AND l.college_id=x.college_id AND l.campus_id=x.campus_id
        JOIN employee_profiles e ON e.employee_profile_id=x.employee_profile_id
        WHERE x.college_id=@CollegeId AND x.campus_id=@CampusId
          AND e.user_id=@ActorId AND e.status=1 AND e.deleted_at IS NULL
        """;

    private const string AssetDetails = """
        SELECT x.assignment_id assignmentId,x.asset_id assetId,a.asset_tag assetTag,a.item_id itemId,
          i.name itemName,l.name locationName,
          a.serial_number serialNumber,x.assigned_at assignedAt,x.acknowledged_at acknowledgedAt,
          x.handover_condition handoverCondition,x.returned_at returnedAt,x.return_condition returnCondition,
          IF(x.returned_at IS NULL,'ASSIGNED','RETURNED') status

        """ + OwnedAssignment;

    public Task<object> MyAssets(InventoryScope s, InventoryOperationsQuery q, CancellationToken ct)
        => EmployeeAssets(s,q,false,ct);

    public Task<object> AssetHistory(InventoryScope s, InventoryOperationsQuery q, CancellationToken ct)
        => EmployeeAssets(s,q,true,ct);

    private Task<object> EmployeeAssets(InventoryScope s, InventoryOperationsQuery q, bool history, CancellationToken ct)
        => Read(s,ct,()=>Page(s,ct,q,AssetDetails + (history ? "" : " AND x.returned_at IS NULL") + """

            AND (@Search IS NULL OR INSTR(a.asset_tag,@Search)>0 OR INSTR(a.serial_number,@Search)>0 OR INSTR(i.name,@Search)>0)
            AND (@Status IS NULL OR @Status=IF(x.returned_at IS NULL,'ASSIGNED','RETURNED'))
            ORDER BY x.assignment_id DESC LIMIT @Limit OFFSET @Offset
            """));

    public Task<object> MyAsset(InventoryScope s, long id, CancellationToken ct)
        => Read(s,ct,()=>One(s,ct,AssetDetails+" AND x.assignment_id=@id",new {id},"assignment"));

    public Task<object> Acknowledge(InventoryScope s, long id, CancellationToken ct)
        => EmployeeAction(s,id,null,"ACKNOWLEDGED",ct);

    public Task<object> RequestReturn(InventoryScope s, long id, AssetIssue request, CancellationToken ct)
        => EmployeeAction(s,id,request,"RETURN",ct);

    public Task<object> RequestRepair(InventoryScope s, long id, AssetIssue request, CancellationToken ct)
        => EmployeeAction(s,id,request,"MAINTENANCE",ct);

    private Task<object> EmployeeAction(InventoryScope s,long id,AssetIssue? request,string kind,CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            var assetId = await Database.QuerySingleOrDefaultAsync<long?>(Cmd(s,ct,
                "SELECT x.asset_id "+OwnedAssignment+" AND x.assignment_id=@id AND x.returned_at IS NULL FOR UPDATE",
                new {id},tx)) ?? throw Missing("active assignment");
            if (kind=="ACKNOWLEDGED")
            {
                await Database.ExecuteAsync(Cmd(s,ct,"""
                    UPDATE inventory_asset_assignments SET acknowledged_at=UTC_TIMESTAMP(6), acknowledged_by=@ActorId
                    WHERE assignment_id=@id AND acknowledged_at IS NULL
                    """,new {id},tx));
                return new { assignmentId=id, acknowledged=true };
            }
            var reason=Required(request?.Reason,300,"reason");
            var sql=kind=="RETURN" ? """
                INSERT INTO inventory_return_requests(assignment_id,reason,requested_by) VALUES(@id,@reason,@ActorId)
                """ : """
                INSERT INTO inventory_maintenance_requests
                    (college_id,campus_id,asset_id,assignment_id,title,description,priority,reported_by)
                VALUES(@CollegeId,@CampusId,@assetId,@id,LEFT(@reason,150),@reason,'NORMAL',@ActorId)
                """;
            await Database.ExecuteAsync(Cmd(s,ct,sql,new {id,assetId,reason},tx));
            return new { requestId=await LastId(s,ct,tx),kind,status=kind=="RETURN"?"PENDING":"OPEN" };
        });

    private const string RequestList = """
        SELECT r.*,x.asset_id assetId,a.asset_tag assetTag,x.responsible_person responsiblePerson FROM (
          SELECT request_id requestId,assignment_id assignmentId,'RETURN' kind,reason,status,requested_at requestedAt
          FROM inventory_return_requests
          UNION ALL
          SELECT maintenance_id,assignment_id,'MAINTENANCE',description,status,reported_at
          FROM inventory_maintenance_requests WHERE assignment_id IS NOT NULL
        ) r JOIN inventory_asset_assignments x ON x.assignment_id=r.assignmentId
        JOIN inventory_assets a ON a.asset_id=x.asset_id
        WHERE x.college_id=@CollegeId AND x.campus_id=@CampusId
          AND (@Status IS NULL OR r.status=@Status)
          AND (@Search IS NULL OR INSTR(a.asset_tag,@Search)>0 OR INSTR(r.reason,@Search)>0)
        """;
    private const string RequestOrder = " ORDER BY r.requestedAt DESC,r.kind,r.requestId DESC LIMIT @Limit OFFSET @Offset";

    public Task<object> MyRequests(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)
        => Read(s,ct,()=>Page(s,ct,q,RequestList+"""
        
            AND EXISTS(SELECT 1 FROM employee_profiles e WHERE e.employee_profile_id=x.employee_profile_id
              AND e.user_id=@ActorId AND e.status=1 AND e.deleted_at IS NULL)
            """+RequestOrder));

    public Task<object> ReturnRequests(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)
        => Read(s,ct,()=>Page(s,ct,q,RequestList+" AND r.kind='RETURN'"+RequestOrder));

    public Task<object> ApproveReturn(InventoryScope s,long id,CancellationToken ct) => DecideReturn(s,id,"APPROVED",ct);
    public Task<object> RejectReturn(InventoryScope s,long id,CancellationToken ct) => DecideReturn(s,id,"REJECTED",ct);

    private Task<object> DecideReturn(InventoryScope s,long id,string status,CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            if(await Database.ExecuteAsync(Cmd(s,ct,"""
                UPDATE inventory_return_requests r JOIN inventory_asset_assignments x USING(assignment_id)
                SET r.status=@status,r.decided_at=UTC_TIMESTAMP(6),r.decided_by=@ActorId
                WHERE x.college_id=@CollegeId AND x.campus_id=@CampusId AND x.returned_at IS NULL
                  AND r.request_id=@id AND r.status='PENDING'
                """,new {id,status},tx))!=1) throw Conflict("No pending return request for this assignment.");
            return new {requestId=id,status};
        });
}
