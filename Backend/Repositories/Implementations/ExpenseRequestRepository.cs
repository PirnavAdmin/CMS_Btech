using System.Data.Common;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class ExpenseRequestRepository : IExpenseRequestRepository
{
    public const string CollegeScopedFromSql = """
        FROM expense_requests e
        LEFT JOIN finance_vendors v ON v.vendor_id=e.vendor_id AND v.college_id=e.college_id
        WHERE e.college_id=@collegeId
          AND (@status IS NULL OR e.status=@status)
          AND (@search IS NULL OR e.request_code LIKE @pattern OR e.category LIKE @pattern
               OR e.description LIKE @pattern OR v.vendor_code LIKE @pattern OR v.vendor_name LIKE @pattern)
        """;

    public const string CreateRequestSql = """
        INSERT INTO expense_requests(college_id,request_code,category,description,amount,vendor_id,status,created_by)
        VALUES(@collegeId,@requestCode,@Category,@Description,@Amount,@VendorId,'REQUESTED',@actorId);
        SELECT LAST_INSERT_ID();
        """;
    public const string CreateHistorySql = """
        INSERT INTO expense_request_history(college_id,expense_request_id,from_status,to_status,action,note,created_by)
        VALUES(@collegeId,@expenseRequestId,NULL,'REQUESTED','CREATED',NULL,@actorId)
        """;
    public const string CreateDocumentMetadataSql = """
        INSERT INTO expense_request_document_metadata(college_id,expense_request_id,label,document_type,reference_code,created_by)
        VALUES(@collegeId,@expenseRequestId,@Label,@DocumentType,@ReferenceCode,@actorId)
        """;
    public const string ActiveVendorCheckSql = """
        SELECT vendor_id FROM finance_vendors
        WHERE vendor_id=@vendorId AND college_id=@collegeId AND status='ACTIVE'
        FOR UPDATE
        """;

    private const string SelectSql = """
        SELECT e.expense_request_id AS ExpenseRequestId,e.college_id AS CollegeId,e.request_code AS RequestCode,
               e.category AS Category,e.description AS Description,e.amount AS Amount,e.vendor_id AS VendorId,
               v.vendor_code AS VendorCode,v.vendor_name AS VendorName,e.status AS Status,
               e.created_by AS CreatedBy,e.created_at AS CreatedAt
        FROM expense_requests e
        LEFT JOIN finance_vendors v ON v.vendor_id=e.vendor_id AND v.college_id=e.college_id
        """;

    public async Task<ExpenseRequestPageDto> ListAsync(DbConnection connection, ExpenseRequestQuery query, long collegeId, CancellationToken cancellationToken)
    {
        var args = new
        {
            collegeId,
            status = query.Status == "ALL" ? null : query.Status,
            search = query.Search,
            pattern = query.Search is null ? null : $"%{query.Search}%",
            query.PageSize,
            offset = (query.Page - 1) * query.PageSize
        };
        var total = await connection.ExecuteScalarAsync<long>(new CommandDefinition(
            $"SELECT COUNT(*) {CollegeScopedFromSql}", args, cancellationToken: cancellationToken));
        var rows = await connection.QueryAsync<ExpenseRequestDto>(new CommandDefinition($"""
            {SelectSql}
            WHERE e.college_id=@collegeId
              AND (@status IS NULL OR e.status=@status)
              AND (@search IS NULL OR e.request_code LIKE @pattern OR e.category LIKE @pattern
                   OR e.description LIKE @pattern OR v.vendor_code LIKE @pattern OR v.vendor_name LIKE @pattern)
            ORDER BY e.created_at DESC,e.expense_request_id DESC LIMIT @PageSize OFFSET @offset
            """, args, cancellationToken: cancellationToken));
        return new ExpenseRequestPageDto { Items = rows.AsList(), Page = query.Page, PageSize = query.PageSize, TotalCount = total };
    }

    public Task<ExpenseRequestDto?> GetAsync(DbConnection connection, long expenseRequestId, long collegeId, CancellationToken cancellationToken) =>
        ReadAsync(connection, expenseRequestId, collegeId, cancellationToken, null);

    private static async Task<ExpenseRequestDto?> ReadAsync(DbConnection connection, long expenseRequestId,
        long collegeId, CancellationToken cancellationToken, DbTransaction? transaction)
    {
        var row = await connection.QuerySingleOrDefaultAsync<ExpenseRequestDto>(new CommandDefinition(
            SelectSql + " WHERE e.expense_request_id=@expenseRequestId AND e.college_id=@collegeId",
            new { expenseRequestId, collegeId }, transaction, cancellationToken: cancellationToken));
        if (row is null) return null;
        row.SupportingDocuments = (await connection.QueryAsync<ExpenseDocumentMetadataDto>(new CommandDefinition("""
            SELECT document_metadata_id AS DocumentMetadataId,label AS Label,document_type AS DocumentType,
                   reference_code AS ReferenceCode,created_at AS CreatedAt
            FROM expense_request_document_metadata
            WHERE expense_request_id=@expenseRequestId AND college_id=@collegeId
            ORDER BY document_metadata_id
            """, new { expenseRequestId, collegeId }, transaction, cancellationToken: cancellationToken))).AsList();
        row.History = (await connection.QueryAsync<ExpenseRequestHistoryDto>(new CommandDefinition("""
            SELECT history_id AS HistoryId,from_status AS FromStatus,to_status AS ToStatus,action AS Action,
                   note AS Note,created_by AS CreatedBy,created_at AS CreatedAt
            FROM expense_request_history
            WHERE expense_request_id=@expenseRequestId AND college_id=@collegeId
            ORDER BY history_id
            """, new { expenseRequestId, collegeId }, transaction, cancellationToken: cancellationToken))).AsList();
        return row;
    }

    public async Task<ExpenseRequestDto> CreateAsync(DbConnection connection, ExpenseRequestCreateRequest request, long collegeId, long actorId, CancellationToken cancellationToken)
    {
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        if (request.VendorId.HasValue)
        {
            var activeVendorId = await connection.ExecuteScalarAsync<long?>(new CommandDefinition(ActiveVendorCheckSql,
                new { vendorId = request.VendorId.Value, collegeId }, transaction, cancellationToken: cancellationToken));
            if (activeVendorId != request.VendorId.Value) throw new BTech.Services.Fees.FeePlanException(404, "Active vendor not found in this college.");
        }

        var requestCode = $"EXP-{Guid.NewGuid():N}";
        var expenseRequestId = await connection.ExecuteScalarAsync<long>(new CommandDefinition(CreateRequestSql,
            new { collegeId, requestCode, request.Category, request.Description, request.Amount,
                request.VendorId, actorId }, transaction, cancellationToken: cancellationToken));

        foreach (var document in request.SupportingDocuments)
            await connection.ExecuteAsync(new CommandDefinition(CreateDocumentMetadataSql,
                new { collegeId, expenseRequestId, document.Label, document.DocumentType,
                    document.ReferenceCode, actorId }, transaction, cancellationToken: cancellationToken));

        await connection.ExecuteAsync(new CommandDefinition(CreateHistorySql,
            new { collegeId, expenseRequestId, actorId }, transaction, cancellationToken: cancellationToken));
        var saved = await ReadAsync(connection, expenseRequestId, collegeId, cancellationToken, transaction)
            ?? throw new InvalidOperationException("The expense request could not be retrieved before commit.");
        await transaction.CommitAsync(cancellationToken);
        return saved;
    }
}
