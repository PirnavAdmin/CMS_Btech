using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using BTech.InventoryManagement;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed partial class InventoryOperationsRepository
{
    private const decimal MoneyLimit = 9999999999999999.99m;
    private const string RequestHead = """
        SELECT pr.purchase_request_id AS purchaseRequestId,pr.request_number AS requestNumber,pr.purpose,pr.department,pr.status,
               pr.requested_by AS requestedBy,u.full_name AS requestedByName,pr.requested_at AS requestedAtUtc,pr.decided_by AS decidedBy,
               pr.decided_at AS decidedAtUtc,pr.decision_notes AS decisionNotes
        FROM inventory_purchase_requests pr
        LEFT JOIN users u ON u.user_id=pr.requested_by
        """;
    private const string OrderHead = """
        SELECT o.purchase_order_id AS purchaseOrderId,o.purchase_request_id AS purchaseRequestId,pr.request_number AS requestNumber,o.vendor_id AS vendorId,
               o.order_number AS orderNumber,o.expected_date AS expectedDate,o.subtotal,o.gst_rate AS gstRate,o.total_amount AS totalAmount,
               o.status,o.created_at AS createdAtUtc,o.created_by AS createdBy
        FROM inventory_purchase_orders o
        LEFT JOIN inventory_purchase_requests pr ON pr.college_id=o.college_id AND pr.campus_id=o.campus_id AND pr.purchase_request_id=o.purchase_request_id
        """;
    private const string ReceiptHead = """
        SELECT receipt_id AS receiptId,purchase_order_id AS purchaseOrderId,location_id AS locationId,
               request_id AS requestId,reference_number AS referenceNumber,created_at AS createdAtUtc,created_by AS createdBy
        FROM inventory_goods_receipts
        """;

    public Task<object> PurchaseRequests(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,$"""
        {RequestHead} WHERE pr.college_id=@CollegeId AND pr.campus_id=@CampusId
          AND (@Status IS NULL OR pr.status=@Status)
          AND (@Search IS NULL OR INSTR(pr.request_number,@Search)>0 OR INSTR(pr.purpose,@Search)>0)
        ORDER BY pr.purchase_request_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> MyPurchaseRequests(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,$"""
        {RequestHead} WHERE pr.college_id=@CollegeId AND pr.campus_id=@CampusId
          AND pr.requested_by=@ActorId
          AND (@Status IS NULL OR pr.status=@Status)
          AND (@Search IS NULL OR INSTR(pr.request_number,@Search)>0 OR INSTR(pr.purpose,@Search)>0)
        ORDER BY pr.purchase_request_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> GetMyPurchaseRequest(InventoryScope s,long id,CancellationToken ct)=>Read(s,ct,async ()=>
    {
        var request=await One(s,ct,RequestHead+" WHERE pr.college_id=@CollegeId AND pr.campus_id=@CampusId AND pr.requested_by=@ActorId AND pr.purchase_request_id=@Id",new {Id=id},"purchase request");
        return new {request,lines=await RequestLines(s,ct,id)};
    });

    public Task<object> GetPurchaseRequest(InventoryScope s,long id,CancellationToken ct)=>Read(s,ct,async ()=>
    {
        var request=await One(s,ct,RequestHead+" WHERE pr.college_id=@CollegeId AND pr.campus_id=@CampusId AND pr.purchase_request_id=@Id",new {Id=id},"purchase request");
        return new {request,lines=await RequestLines(s,ct,id)};
    });

    public Task<object> CreatePurchaseRequest(InventoryScope s,InventoryPurchaseRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var lines=r.Lines ?? throw Invalid("At least one line is required.");
        if(lines.Count is <1 or >100 || lines.Any(x=>x is null || x.ItemId<=0) || lines.Select(x=>x.ItemId).Distinct().Count()!=lines.Count)
            throw Invalid("Provide one to 100 distinct inventory items.");
        decimal subtotal=0;
        foreach(var line in lines.OrderBy(x=>x.ItemId))
        {
            var kind=await ActiveItemType(s,ct,line.ItemId,tx);
            var quantity=Number(line.Quantity,3,false,"quantity");
            if(kind=="ASSET" && quantity!=decimal.Truncate(quantity)) throw Invalid("Asset quantities must be whole numbers.");
            var rate=Number(line.UnitPrice,2,true,"unitPrice");
            if(rate>0 && quantity>MoneyLimit/rate) throw Invalid("Line total exceeds the supported amount.");
            subtotal+=decimal.Round(quantity*rate,2,MidpointRounding.AwayFromZero);
            if(subtotal>MoneyLimit) throw Invalid("Purchase request exceeds the supported amount.");
        }
        await Database.ExecuteAsync(Cmd(s,ct,"""
            INSERT INTO inventory_purchase_requests(college_id,campus_id,request_number,purpose,department,requested_by)
            VALUES(@CollegeId,@CampusId,@Number,@Purpose,@Department,@ActorId)
            """,new {Number=Required(r.RequestNumber,50,"requestNumber"),Purpose=Required(r.Purpose,500,"purpose"),
                Department=Text(r.Department,150,"department")},tx));
        var id=await LastId(s,ct,tx);
        foreach(var line in lines)
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_purchase_request_lines(college_id,campus_id,purchase_request_id,item_id,quantity,unit_price)
                VALUES(@CollegeId,@CampusId,@Id,@ItemId,@Quantity,@UnitPrice)
                """,new {Id=id,line.ItemId,line.Quantity,line.UnitPrice},tx));
        return new {purchaseRequestId=id,status="PENDING",subtotal};
    });

    public Task<object> DecidePurchaseRequest(InventoryScope s,long id,InventoryPurchaseDecision r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        var next=Token(r.Status,"status","APPROVED","REJECTED");
        var notes=next=="REJECTED" ? Required(r.Notes,300,"notes") : Text(r.Notes,300,"notes");
        if(await RequestStatus(s,ct,id,tx)!="PENDING") throw Conflict("Only a pending request may be approved or rejected.");
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_purchase_requests SET status=@Status,decided_by=@ActorId,decided_at=UTC_TIMESTAMP(6),decision_notes=@Notes
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_request_id=@Id
            """,new {Id=id,Status=next,Notes=notes},tx));
        return new {purchaseRequestId=id,status=next};
    });

    public Task<object> PurchaseOrders(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,$"""
        {OrderHead} WHERE o.college_id=@CollegeId AND o.campus_id=@CampusId
          AND (@Status IS NULL OR o.status=@Status) AND (@Search IS NULL OR INSTR(o.order_number,@Search)>0 OR INSTR(COALESCE(pr.request_number,''),@Search)>0)
        ORDER BY o.purchase_order_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> GetPurchaseOrder(InventoryScope s,long id,CancellationToken ct)=>Read(s,ct,async ()=>
    {
        var order=await One(s,ct,OrderHead+" WHERE o.college_id=@CollegeId AND o.campus_id=@CampusId AND o.purchase_order_id=@Id",new {Id=id},"purchase order");
        var rows=await OrderLines(s,ct,id);
        return new {order,lines=rows.Select(x=>new {x.ItemId,x.Quantity,x.UnitPrice,x.Received,x.Damaged,remaining=x.Quantity-x.Received})};
    });

    public Task<object> CreatePurchaseOrder(InventoryScope s,InventoryPurchaseOrderRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        if(await RequestStatus(s,ct,r.PurchaseRequestId,tx)!="APPROVED") throw Conflict("Approve the purchase request before creating a purchase order.");
        var vendorActive=await Database.QuerySingleOrDefaultAsync<int?>(Cmd(s,ct,"""
            SELECT is_active FROM inventory_vendors WHERE college_id=@CollegeId AND campus_id=@CampusId AND vendor_id=@Id FOR UPDATE
            """,new {Id=r.VendorId},tx));
        if(vendorActive!=1) throw Missing("active vendor");
        var lines=await RequestLines(s,ct,r.PurchaseRequestId,tx);
        if(lines.Count==0) throw Conflict("The approved request has no items.");
        var subtotal=lines.Sum(x=>decimal.Round(x.Quantity*x.UnitPrice,2,MidpointRounding.AwayFromZero));
        var rate=Number(r.GstRate,2,true,"gstRate");
        if(rate>100) throw Invalid("gstRate must be between 0 and 100.");
        var total=subtotal+decimal.Round(subtotal*rate/100m,2,MidpointRounding.AwayFromZero);
        Number(total,2,true,"totalAmount");
        await Database.ExecuteAsync(Cmd(s,ct,"""
            INSERT INTO inventory_purchase_orders
                (college_id,campus_id,purchase_request_id,vendor_id,order_number,expected_date,subtotal,gst_rate,total_amount,created_by)
            VALUES(@CollegeId,@CampusId,@PurchaseRequestId,@VendorId,@Number,@Expected,@Subtotal,@Rate,@Total,@ActorId)
            """,new {r.PurchaseRequestId,r.VendorId,Number=Required(r.OrderNumber,50,"orderNumber"),
                Expected=r.ExpectedDate?.ToDateTime(TimeOnly.MinValue),Subtotal=subtotal,Rate=rate,Total=total},tx));
        var id=await LastId(s,ct,tx);
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_purchase_requests SET status='ORDERED'
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_request_id=@Id
            """,new {Id=r.PurchaseRequestId},tx));
        return new {purchaseOrderId=id,status="ORDERED",totalAmount=total};
    });

    public Task<object> Receipts(InventoryScope s,InventoryOperationsQuery q,CancellationToken ct)=>Read(s,ct,()=>Page(s,ct,q,$"""
        {ReceiptHead} WHERE college_id=@CollegeId AND campus_id=@CampusId
          AND (@PurchaseOrderId IS NULL OR purchase_order_id=@PurchaseOrderId)
          AND (@Search IS NULL OR INSTR(reference_number,@Search)>0)
        ORDER BY receipt_id DESC LIMIT @Limit OFFSET @Offset
        """));

    public Task<object> GetReceipt(InventoryScope s,long id,CancellationToken ct)=>Read(s,ct,async ()=>
    {
        var receipt=await One(s,ct,ReceiptHead+" WHERE college_id=@CollegeId AND campus_id=@CampusId AND receipt_id=@Id",new {Id=id},"goods receipt");
        var lines=await Database.QueryAsync(Cmd(s,ct,"""
            SELECT item_id AS itemId,accepted_qty AS acceptedQty,damaged_qty AS damagedQty
            FROM inventory_goods_receipt_lines WHERE college_id=@CollegeId AND campus_id=@CampusId AND receipt_id=@Id
            ORDER BY item_id
            """,new {Id=id}));
        return new {receipt,lines};
    });

    public Task<object> CreateReceipt(InventoryScope s,InventoryReceiptRequest r,CancellationToken ct)=>Write(s,ct,async tx=>
    {
        if(r.RequestId==Guid.Empty) throw Invalid("A non-empty requestId is required.");
        var input=r.Lines ?? throw Invalid("At least one receipt line is required.");
        if(input.Count is <1 or >100 || input.Any(x=>x is null || x.ItemId<=0) || input.Select(x=>x.ItemId).Distinct().Count()!=input.Count)
            throw Invalid("Provide one to 100 distinct item lines.");
        var lines=input.OrderBy(x=>x.ItemId).ToArray();
        var reference=Text(r.ReferenceNumber,80,"referenceNumber");
        var requestId=r.RequestId.ToString("D");
        var payload=JsonSerializer.SerializeToUtf8Bytes(new
        {
            r.PurchaseOrderId,r.LocationId,Reference=reference,
            Lines=lines.Select(x=>new {x.ItemId,Accepted=x.AcceptedQty.ToString("G29",CultureInfo.InvariantCulture),
                Damaged=x.DamagedQty.ToString("G29",CultureInfo.InvariantCulture)})
        });
        var fingerprint=Convert.ToHexString(SHA256.HashData(payload));
        var status=await Database.QuerySingleOrDefaultAsync<string>(Cmd(s,ct,"""
            SELECT status FROM inventory_purchase_orders
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_order_id=@Id FOR UPDATE
            """,new {Id=r.PurchaseOrderId},tx)) ?? throw Missing("purchase order");
        var previous=await Database.QuerySingleOrDefaultAsync<ReceiptReplay>(Cmd(s,ct,"""
            SELECT receipt_id AS receiptId,payload_hash AS payloadHash,created_by AS createdBy
            FROM inventory_goods_receipts WHERE college_id=@CollegeId AND campus_id=@CampusId AND request_id=@RequestId
            """,new {RequestId=requestId},tx));
        if(previous is not null)
        {
            if(previous.PayloadHash!=fingerprint || previous.CreatedBy!=s.ActorId) throw Conflict("This requestId is already used for a different receipt.");
            return new {previous.ReceiptId,requestId,replayed=true};
        }

        if(status=="RECEIVED") throw Conflict("This order is already fully received.");
        await RequireLocation(s,ct,r.LocationId,tx);
        var ordered=(await OrderLines(s,ct,r.PurchaseOrderId,tx)).ToDictionary(x=>x.ItemId);
        foreach(var line in lines)
        {
            if(!ordered.TryGetValue(line.ItemId,out var orderLine)) throw Invalid("Every receipt item must belong to the purchase order.");
            var accepted=Number(line.AcceptedQty,3,true,"acceptedQty");
            var damaged=Number(line.DamagedQty,3,true,"damagedQty");
            if(accepted+damaged==0 || accepted+damaged>orderLine.Quantity-orderLine.Received)
                throw Conflict("Receipt quantity must be positive and within the outstanding order quantity.");
            if(accepted>0)
            {
                var kind=await ActiveItemType(s,ct,line.ItemId,tx);
                if(kind=="ASSET" && (accepted!=decimal.Truncate(accepted) || damaged!=decimal.Truncate(damaged)))
                    throw Invalid("Asset receipt quantities must be whole numbers.");
            }
            else if(orderLine.ItemType=="ASSET" && damaged!=decimal.Truncate(damaged))
                throw Invalid("Asset receipt quantities must be whole numbers.");
            orderLine.Received+=accepted;
        }
        await Database.ExecuteAsync(Cmd(s,ct,"""
            INSERT INTO inventory_goods_receipts
                (college_id,campus_id,purchase_order_id,location_id,request_id,payload_hash,reference_number,created_by)
            VALUES(@CollegeId,@CampusId,@PurchaseOrderId,@LocationId,@RequestId,@Fingerprint,@Reference,@ActorId)
            """,new {r.PurchaseOrderId,r.LocationId,RequestId=requestId,Fingerprint=fingerprint,Reference=reference},tx));
        var receiptId=await LastId(s,ct,tx);
        foreach(var line in lines)
        {
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_goods_receipt_lines(college_id,campus_id,receipt_id,item_id,accepted_qty,damaged_qty)
                VALUES(@CollegeId,@CampusId,@ReceiptId,@ItemId,@AcceptedQty,@DamagedQty)
                """,new {ReceiptId=receiptId,line.ItemId,line.AcceptedQty,line.DamagedQty},tx));
            if(line.AcceptedQty==0) continue;
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_stock_balances(college_id,campus_id,item_id,location_id,quantity)
                VALUES(@CollegeId,@CampusId,@ItemId,@LocationId,@Quantity)
                ON DUPLICATE KEY UPDATE quantity=quantity+@Quantity
                """,new {line.ItemId,r.LocationId,Quantity=line.AcceptedQty},tx));
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_stock_movements
                    (college_id,campus_id,item_id,request_id,movement_type,quantity,to_location_id,reference_number,remarks,created_by)
                VALUES(@CollegeId,@CampusId,@ItemId,@MovementRequestId,'RECEIVE',@Quantity,@LocationId,@Reference,'Goods receipt',@ActorId)
                """,new {line.ItemId,MovementRequestId=Guid.NewGuid().ToString("D"),Quantity=line.AcceptedQty,
                    r.LocationId,Reference=$"GRN-{receiptId}"},tx));
        }
        var next=ordered.Values.All(x=>x.Received==x.Quantity) ? "RECEIVED"
                 : ordered.Values.Any(x=>x.Received>0) ? "PARTIALLY_RECEIVED" : "ORDERED";
        await Database.ExecuteAsync(Cmd(s,ct,"""
            UPDATE inventory_purchase_orders SET status=@Status
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_order_id=@Id
            """,new {Status=next,Id=r.PurchaseOrderId},tx));
        return new {receiptId,requestId,replayed=false,orderStatus=next};
    });

    private async Task<string> RequestStatus(InventoryScope s,CancellationToken ct,long id,DbTransaction tx)=>
        await Database.QuerySingleOrDefaultAsync<string>(Cmd(s,ct,"""
            SELECT status FROM inventory_purchase_requests
            WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_request_id=@Id FOR UPDATE
            """,new {Id=id},tx)) ?? throw Missing("purchase request");

    private async Task<IReadOnlyList<PurchaseLineState>> RequestLines(InventoryScope s,CancellationToken ct,long id,DbTransaction? tx=null)=>
        (await Database.QueryAsync<PurchaseLineState>(Cmd(s,ct,"""
            SELECT item_id AS itemId,quantity,unit_price AS unitPrice
            FROM inventory_purchase_request_lines WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_request_id=@Id
            ORDER BY item_id
            """,new {Id=id},tx))).AsList();

    private async Task<IReadOnlyList<PurchaseLineState>> OrderLines(InventoryScope s,CancellationToken ct,long id,DbTransaction? tx=null)=>
        (await Database.QueryAsync<PurchaseLineState>(Cmd(s,ct,"""
            SELECT pl.item_id AS itemId,pl.quantity,pl.unit_price AS unitPrice,i.item_type AS itemType,
              COALESCE((SELECT SUM(rl.accepted_qty) FROM inventory_goods_receipts r
                JOIN inventory_goods_receipt_lines rl USING(college_id,campus_id,receipt_id)
                WHERE r.college_id=o.college_id AND r.campus_id=o.campus_id AND r.purchase_order_id=o.purchase_order_id
                  AND rl.item_id=pl.item_id),0) AS received,
              COALESCE((SELECT SUM(rl.damaged_qty) FROM inventory_goods_receipts r
                JOIN inventory_goods_receipt_lines rl USING(college_id,campus_id,receipt_id)
                WHERE r.college_id=o.college_id AND r.campus_id=o.campus_id AND r.purchase_order_id=o.purchase_order_id
                  AND rl.item_id=pl.item_id),0) AS damaged
            FROM inventory_purchase_orders o JOIN inventory_purchase_request_lines pl USING(college_id,campus_id,purchase_request_id)
            JOIN inventory_items i ON i.college_id=pl.college_id AND i.campus_id=pl.campus_id AND i.item_id=pl.item_id
            WHERE o.college_id=@CollegeId AND o.campus_id=@CampusId AND o.purchase_order_id=@Id ORDER BY pl.item_id
            """,new {Id=id},tx))).AsList();

    private sealed class PurchaseLineState
    {
        public long ItemId { get; set; }
        public decimal Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public string ItemType { get; set; }="";
        public decimal Received { get; set; }
        public decimal Damaged { get; set; }
    }
    private sealed class ReceiptReplay
    {
        public long ReceiptId { get; set; }
        public string PayloadHash { get; set; }="";
        public long CreatedBy { get; set; }
    }
}
