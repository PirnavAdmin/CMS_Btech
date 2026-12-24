using System.Data.Common;
using BTech.InventoryManagement;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed partial class InventoryOperationsRepository
{
    private const string InvoiceJoin = """
        FROM inventory_supplier_invoices i
        JOIN inventory_purchase_orders o USING(college_id,campus_id,purchase_order_id,vendor_id)
        JOIN inventory_vendors v USING(college_id,campus_id,vendor_id)
        """;
    private const string FinanceScope = " WHERE i.college_id=@CollegeId AND i.campus_id=@CampusId ";
    private const string InvoiceSql = """
        SELECT i.invoice_id invoiceId,i.invoice_number invoiceNumber,i.invoice_date invoiceDate,
               i.purchase_order_id purchaseOrderId,o.order_number orderNumber,i.vendor_id vendorId,v.name vendorName,
               i.total,i.paid,i.total-i.paid balance,i.status,i.created_by createdBy,i.created_at createdAtUtc,
               i.decided_by decidedBy,i.decided_at decidedAtUtc,i.notes
        """ + " " + InvoiceJoin + FinanceScope;
    private const string PaymentSql = """
        SELECT p.payment_request_id paymentRequestId,
               CASE WHEN p.status='VERIFIED' THEN p.payment_request_id END paymentId,
               i.invoice_id invoiceId,i.invoice_number invoiceNumber,i.purchase_order_id purchaseOrderId,
               o.order_number orderNumber,i.vendor_id vendorId,v.name vendorName,i.total,i.paid,i.total-i.paid balance,
               p.amount,p.payment_date paymentDate,p.method,p.payment_reference AS `reference`,p.status,
               p.created_by createdBy,p.created_at createdAtUtc,p.decided_by decidedBy,p.decided_at decidedAtUtc,p.notes
        """ + " " + InvoiceJoin + " JOIN inventory_payment_requests p USING(college_id,campus_id,invoice_id) " + FinanceScope;

    public Task<object> Invoices(InventoryScope s, InventoryFinanceQuery q, CancellationToken ct)
        => FinancePage(s, q, ct, payments: false);

    public Task<object> PaymentRequests(InventoryScope s, InventoryFinanceQuery q, CancellationToken ct)
        => FinancePage(s, q, ct, payments: true);

    public Task<object> Payments(InventoryScope s, InventoryFinanceQuery q, CancellationToken ct)
        => FinancePage(s, q with { Status = "VERIFIED" }, ct, payments: true);

    private Task<object> FinancePage(InventoryScope s, InventoryFinanceQuery q, CancellationToken ct, bool payments)
        => Read(s, ct, async () =>
        {
            if (q.Page < 1 || q.PageSize is < 1 or > 100 || q.From > q.To ||
                q.InvoiceId <= 0 || q.VendorId <= 0 || q.PurchaseOrderId <= 0)
                throw Invalid("Invalid pagination, date range or record ID.");
            var date = payments ? "p.payment_date" : "i.invoice_date";
            var status = payments ? "p.status" : "i.status";
            var key = payments ? "p.payment_request_id" : "i.invoice_id";
            var sql = (payments ? PaymentSql : InvoiceSql) + $"""
                AND (@Status IS NULL OR {status}=@Status)
                AND (@Start IS NULL OR {date}>=@Start) AND (@End IS NULL OR {date}<=@End)
                AND (@InvoiceId IS NULL OR i.invoice_id=@InvoiceId)
                AND (@VendorId IS NULL OR i.vendor_id=@VendorId)
                AND (@PurchaseOrderId IS NULL OR i.purchase_order_id=@PurchaseOrderId)
                AND (@Search IS NULL OR INSTR(i.invoice_number,@Search)>0 OR INSTR(v.name,@Search)>0
                     OR INSTR(o.order_number,@Search)>0)
                ORDER BY {key} DESC LIMIT @Limit OFFSET @Offset
                """;
            var rows = (await Database.QueryAsync(Cmd(s,ct,sql,new {
                q.InvoiceId,q.VendorId,q.PurchaseOrderId,Status=Text(q.Status,25)?.ToUpperInvariant(),
                Start=q.From?.ToDateTime(TimeOnly.MinValue),End=q.To?.ToDateTime(TimeOnly.MinValue),
                Search=Text(q.Search,150),Limit=q.PageSize+1,Offset=((long)q.Page-1)*q.PageSize
            }))).AsList();
            return new { items=rows.Take(q.PageSize).ToArray(), q.Page, q.PageSize, hasNext=rows.Count>q.PageSize };
        });

    private Task<object> InvoiceRow(InventoryScope s, long id, CancellationToken ct, DbTransaction? tx = null)
        => One(s,ct,InvoiceSql+"AND i.invoice_id=@id",new { id },"supplier invoice",tx);

    public Task<object> Invoice(InventoryScope s, long id, CancellationToken ct)
        => Read(s,ct,async () =>
        {
            await using var tx = await Database.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead,ct);
            var invoice = await InvoiceRow(s,id,ct,tx);
            var goodsReceiptIds = await Database.QueryAsync<long>(Cmd(s,ct,"""
                SELECT receipt_id FROM inventory_invoice_receipts
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND invoice_id=@id
                """,new { id },tx));
            var payments = await Database.QueryAsync(Cmd(s,ct,PaymentSql+
                "AND i.invoice_id=@id ORDER BY p.payment_request_id DESC",new { id },tx));
            await tx.CommitAsync(ct);
            return new { invoice,goodsReceiptIds,payments };
        });

    private Task<object> PaymentRow(InventoryScope s, long id, CancellationToken ct, DbTransaction? tx = null)
        => One(s,ct,PaymentSql+"AND p.payment_request_id=@id",new { id },"payment request",tx);

    public Task<object> PaymentRequest(InventoryScope s, long id, CancellationToken ct)
        => Read(s,ct,() => PaymentRow(s,id,ct));

    private static void ValidateBill(decimal amount, DateOnly date)
    {
        if (amount <= 0 || amount > MoneyLimit || decimal.Round(amount,2) != amount || date.Year < 1000)
            throw Invalid("Provide a valid date and a positive amount with at most two decimal places.");
    }

    public Task<object> SubmitInvoice(InventoryScope s, SupplierInvoiceInput b, CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            ValidateBill(b.Total,b.InvoiceDate);
            var number = Required(b.InvoiceNumber,80,"invoiceNumber");
            var ids = b.GoodsReceiptIds;
            if (b.PurchaseOrderId <= 0 || ids is not { Length: > 0 and <= 1000 } ||
                ids.Any(x => x <= 0) || ids.Distinct().Count() != ids.Length)
                throw Invalid("Select a purchase order and distinct goods receipts.");
            var order = await Database.QuerySingleOrDefaultAsync<(long Vendor,decimal Total,string Status)>(Cmd(s,ct,"""
                SELECT vendor_id,total_amount,status FROM inventory_purchase_orders
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_order_id=@PurchaseOrderId FOR UPDATE
                """,new { b.PurchaseOrderId },tx));
            if (order.Vendor == 0) throw Missing("purchase order");
            if (order.Status is not ("RECEIVED" or "PARTIALLY_RECEIVED")) throw Conflict("Goods have not been received.");
            var count = await Database.ExecuteScalarAsync<int>(Cmd(s,ct,"""
                SELECT COUNT(*) FROM inventory_goods_receipts r
                WHERE r.college_id=@CollegeId AND r.campus_id=@CampusId AND r.purchase_order_id=@PurchaseOrderId
                  AND r.receipt_id IN @ids AND EXISTS (SELECT 1 FROM inventory_goods_receipt_lines l
                    WHERE l.college_id=r.college_id AND l.campus_id=r.campus_id AND l.receipt_id=r.receipt_id AND l.accepted_qty>0)
                """,new { b.PurchaseOrderId,ids },tx));
            if (count != ids.Length) throw Invalid("Each receipt must include accepted goods for this order.");
            var billed = await Database.ExecuteScalarAsync<decimal>(Cmd(s,ct,"""
                SELECT COALESCE(SUM(total),0) FROM inventory_supplier_invoices
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_order_id=@PurchaseOrderId AND status<>'REJECTED'
                """,new { b.PurchaseOrderId },tx));
            if (billed+b.Total > order.Total) throw Conflict("Invoices exceed the purchase order total.");
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_supplier_invoices
                (college_id,campus_id,vendor_id,purchase_order_id,invoice_number,invoice_date,total,created_by)
                VALUES (@CollegeId,@CampusId,@Vendor,@PurchaseOrderId,@number,@date,@Total,@ActorId)
                """,new { order.Vendor,b.PurchaseOrderId,number,date=b.InvoiceDate.ToDateTime(TimeOnly.MinValue),b.Total },tx));
            var id = await LastId(s,ct,tx);
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_invoice_receipts(college_id,campus_id,invoice_id,receipt_id)
                SELECT college_id,campus_id,@id,receipt_id FROM inventory_goods_receipts
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND purchase_order_id=@PurchaseOrderId AND receipt_id IN @ids
                """,new { id,b.PurchaseOrderId,ids },tx));
            return await InvoiceRow(s,id,ct,tx);
        });

    public Task<object> SubmitPayment(InventoryScope s, SupplierPaymentInput b, CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            ValidateBill(b.Amount,b.PaymentDate);
            var method = Required(b.Method,40,"method");
            var reference = Text(b.Reference,120,"reference");
            var invoice = await Database.QuerySingleOrDefaultAsync<(string Status,decimal Balance)>(Cmd(s,ct,"""
                SELECT status,total-paid FROM inventory_supplier_invoices
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND invoice_id=@InvoiceId FOR UPDATE
                """,new { b.InvoiceId },tx));
            if (invoice.Status == null) throw Missing("supplier invoice");
            if (invoice.Status is not ("VERIFIED" or "PARTIALLY_PAID") || b.Amount > invoice.Balance)
                throw Conflict("Payment requires a verified invoice with sufficient balance.");
            await Database.ExecuteAsync(Cmd(s,ct,"""
                INSERT INTO inventory_payment_requests
                (college_id,campus_id,invoice_id,amount,payment_date,method,payment_reference,created_by)
                VALUES (@CollegeId,@CampusId,@InvoiceId,@Amount,@date,@method,@reference,@ActorId)
                """,new { b.InvoiceId,b.Amount,date=b.PaymentDate.ToDateTime(TimeOnly.MinValue),method,reference },tx));
            return await PaymentRow(s,await LastId(s,ct,tx),ct,tx);
        });

    private static (string Status,string? Notes) FinanceDecision(InventoryFinanceDecision input)
    {
        var notes = Text(input.Notes,500,"notes");
        return Required(input.Decision,12,"decision").ToUpperInvariant() switch
        {
            "VERIFY" => ("VERIFIED",notes),
            "REJECT" when notes != null => ("REJECTED",notes),
            "REJECT" => throw Invalid("Provide a rejection reason."),
            _ => throw Invalid("Use verify or reject.")
        };
    }

    public Task<object> DecideInvoice(InventoryScope s, long id, InventoryFinanceDecision b, CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            var (status,notes) = FinanceDecision(b);
            var changed = await Database.ExecuteAsync(Cmd(s,ct,"""
                UPDATE inventory_supplier_invoices SET status=@status,notes=@notes,decided_by=@ActorId,decided_at=UTC_TIMESTAMP(6)
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND invoice_id=@id AND status='PENDING'
                """,new { id,status,notes },tx));
            var invoice = await InvoiceRow(s,id,ct,tx);
            if (changed != 1) throw Conflict("Invoice already decided.");
            return invoice;
        });

    public Task<object> DecidePayment(InventoryScope s, long id, InventoryFinanceDecision b, CancellationToken ct)
        => Write(s,ct,async tx =>
        {
            var (status,notes) = FinanceDecision(b);
            var request = await Database.QuerySingleOrDefaultAsync<(long InvoiceId,decimal Amount,string Status)>(Cmd(s,ct,"""
                SELECT invoice_id,amount,status FROM inventory_payment_requests
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND payment_request_id=@id FOR UPDATE
                """,new { id },tx));
            if (request.Status == null) throw Missing("payment request");
            if (request.Status != "PENDING") throw Conflict("Payment already decided.");
            if (status == "VERIFIED")
            {
                // MySQL evaluates assignments in order. Calculate status before increasing paid.
                var changed = await Database.ExecuteAsync(Cmd(s,ct,"""
                    UPDATE inventory_supplier_invoices
                    SET status=IF(total=paid+@Amount,'PAID','PARTIALLY_PAID'),paid=paid+@Amount
                    WHERE college_id=@CollegeId AND campus_id=@CampusId AND invoice_id=@InvoiceId
                      AND status IN ('VERIFIED','PARTIALLY_PAID') AND total-paid>=@Amount
                    """,new { request.InvoiceId,request.Amount },tx));
                if (changed != 1) throw Conflict("Payment exceeds the current payable balance.");
            }
            await Database.ExecuteAsync(Cmd(s,ct,"""
                UPDATE inventory_payment_requests SET status=@status,notes=@notes,decided_by=@ActorId,decided_at=UTC_TIMESTAMP(6)
                WHERE college_id=@CollegeId AND campus_id=@CampusId AND payment_request_id=@id
                """,new { id,status,notes },tx));
            return await PaymentRow(s,id,ct,tx);
        });
}
