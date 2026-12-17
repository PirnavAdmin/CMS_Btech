using System.Data.Common;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class StaffFinanceRequestRepository : IStaffFinanceRequestRepository
{
    public const string EmployeeProfileSql = """
        SELECT ep.employee_profile_id
        FROM employee_profiles ep JOIN users u ON u.user_id=ep.user_id
        WHERE ep.user_id=@userId AND u.college_id=@collegeId AND u.status=1 AND u.deleted_at IS NULL
          AND ep.status=1 AND ep.deleted_at IS NULL
        ORDER BY ep.employee_profile_id LIMIT 2
        """;

    public const string CollegeScopedFromSql = """
        FROM staff_finance_requests r
        JOIN employee_profiles ep ON ep.employee_profile_id=r.employee_profile_id
        JOIN users u ON u.user_id=ep.user_id AND u.college_id=r.college_id
        WHERE r.college_id=@collegeId
          AND (@requestType IS NULL OR r.request_type=@requestType)
          AND (@search IS NULL OR r.request_code LIKE @pattern OR r.category LIKE @pattern
               OR r.description LIKE @pattern OR u.full_name LIKE @pattern OR u.employee_user_id LIKE @pattern)
        """;

    public const string CreateRequestSql = """
        INSERT INTO staff_finance_requests(college_id,employee_profile_id,request_type,request_code,category,description,amount,status,created_by)
        SELECT @collegeId,ep.employee_profile_id,@RequestType,@requestCode,@Category,@Description,@Amount,'REQUESTED',@actorId
        FROM employee_profiles ep JOIN users u ON u.user_id=ep.user_id
        WHERE ep.employee_profile_id=@employeeProfileId AND ep.status=1 AND ep.deleted_at IS NULL
          AND u.college_id=@collegeId AND u.status=1 AND u.deleted_at IS NULL
        """;

    public const string CreateHistorySql = """
        INSERT INTO staff_finance_request_history(college_id,request_id,from_status,to_status,action,created_by)
        VALUES(@collegeId,@requestId,NULL,'REQUESTED','CREATED',@actorId)
        """;

    public const string CreateDocumentMetadataSql = """
        INSERT INTO staff_finance_request_document_metadata(college_id,request_id,label,document_type,reference_code,created_by)
        VALUES(@collegeId,@requestId,@Label,@DocumentType,@ReferenceCode,@actorId)
        """;

    private const string SelectSql = """
        SELECT r.request_id AS RequestId,r.college_id AS CollegeId,r.employee_profile_id AS EmployeeProfileId,
               u.user_id AS RequesterUserId,u.full_name AS RequesterName,u.employee_user_id AS RequesterEmployeeId,
               r.request_type AS RequestType,r.request_code AS RequestCode,r.category AS Category,
               r.description AS Description,r.amount AS Amount,r.status AS Status,
               r.created_by AS CreatedBy,r.created_at AS CreatedAt
        FROM staff_finance_requests r
        JOIN employee_profiles ep ON ep.employee_profile_id=r.employee_profile_id
        JOIN users u ON u.user_id=ep.user_id AND u.college_id=r.college_id
        """;

    public async Task<long?> FindActiveEmployeeProfileIdAsync(DbConnection connection, long collegeId, long userId, CancellationToken cancellationToken)
    {
        var ids = (await connection.QueryAsync<long>(new CommandDefinition(EmployeeProfileSql,
            new { collegeId, userId }, cancellationToken: cancellationToken))).AsList();
        return ids.Count == 1 ? ids[0] : null;
    }

    public async Task<StaffFinanceRequestPageDto> ListAsync(DbConnection connection, StaffFinanceRequestQuery query, long collegeId, CancellationToken cancellationToken)
    {
        var args = new { collegeId, requestType = query.RequestType, search = query.Search,
            pattern = query.Search is null ? null : $"%{query.Search}%", query.PageSize,
            offset = (query.Page - 1) * query.PageSize };
        var countSql = $"SELECT COUNT(*) {CollegeScopedFromSql}";
        var total = await connection.ExecuteScalarAsync<long>(new CommandDefinition(countSql, args, cancellationToken: cancellationToken));
        var rows = await connection.QueryAsync<StaffFinanceRequestDto>(new CommandDefinition($"""
            {SelectSql}
            WHERE r.college_id=@collegeId
              AND (@requestType IS NULL OR r.request_type=@requestType)
              AND (@search IS NULL OR r.request_code LIKE @pattern OR r.category LIKE @pattern
                   OR r.description LIKE @pattern OR u.full_name LIKE @pattern OR u.employee_user_id LIKE @pattern)
            ORDER BY r.created_at DESC,r.request_id DESC LIMIT @PageSize OFFSET @offset
            """, args, cancellationToken: cancellationToken));
        return new StaffFinanceRequestPageDto { Items = rows.AsList(), Page = query.Page, PageSize = query.PageSize, TotalCount = total };
    }

    public async Task<StaffFinanceRequestDto?> GetAsync(DbConnection connection, long requestId, long collegeId, CancellationToken cancellationToken, DbTransaction? transaction = null)
    {
        var row = await connection.QuerySingleOrDefaultAsync<StaffFinanceRequestDto>(new CommandDefinition(
            SelectSql + " WHERE r.request_id=@requestId AND r.college_id=@collegeId",
            new { requestId, collegeId }, transaction, cancellationToken: cancellationToken));
        if (row is null) return null;
        row.SupportingDocuments = (await connection.QueryAsync<ExpenseDocumentMetadataDto>(new CommandDefinition("""
            SELECT document_metadata_id AS DocumentMetadataId,label AS Label,document_type AS DocumentType,
                   reference_code AS ReferenceCode,created_at AS CreatedAt
            FROM staff_finance_request_document_metadata
            WHERE request_id=@requestId AND college_id=@collegeId ORDER BY document_metadata_id
            """, new { requestId, collegeId }, transaction, cancellationToken: cancellationToken))).AsList();
        row.History = (await connection.QueryAsync<StaffFinanceRequestHistoryDto>(new CommandDefinition("""
            SELECT history_id AS HistoryId,from_status AS FromStatus,to_status AS ToStatus,action AS Action,
                   created_by AS CreatedBy,created_at AS CreatedAt
            FROM staff_finance_request_history
            WHERE request_id=@requestId AND college_id=@collegeId ORDER BY history_id
            """, new { requestId, collegeId }, transaction, cancellationToken: cancellationToken))).AsList();
        return row;
    }

    public async Task<StaffFinanceRequestDto> CreateAsync(DbConnection connection, StaffFinanceRequestCreateRequest request, long collegeId, long employeeProfileId, long actorId, CancellationToken cancellationToken)
    {
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var code = $"SFR-{Guid.NewGuid():N}";
        var inserted = await connection.ExecuteAsync(new CommandDefinition(CreateRequestSql,
            new { collegeId, employeeProfileId, request.RequestType, requestCode = code, request.Category,
                request.Description, request.Amount, actorId }, transaction, cancellationToken: cancellationToken));
        if (inserted != 1) throw new BTech.Services.Fees.FeePlanException(403, "An active staff record in the authenticated college is required.");
        var requestId = await connection.ExecuteScalarAsync<long>(new CommandDefinition(
            "SELECT LAST_INSERT_ID()", transaction: transaction, cancellationToken: cancellationToken));

        foreach (var document in request.SupportingDocuments)
            await connection.ExecuteAsync(new CommandDefinition(CreateDocumentMetadataSql,
                new { collegeId, requestId, document.Label, document.DocumentType, document.ReferenceCode, actorId },
                transaction, cancellationToken: cancellationToken));
        await connection.ExecuteAsync(new CommandDefinition(CreateHistorySql,
            new { collegeId, requestId, actorId }, transaction, cancellationToken: cancellationToken));
        var result = await GetAsync(connection, requestId, collegeId, cancellationToken, transaction);
        await transaction.CommitAsync(cancellationToken);
        return result!;
    }
}
