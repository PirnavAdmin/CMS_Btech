using System.Data.Common;
using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class FinanceVendorRepository : IFinanceVendorRepository
{
    public const string CollegeScopedFromSql = """
        FROM finance_vendors v
        WHERE v.college_id=@collegeId
          AND (@status IS NULL OR v.status=@status)
          AND (@search IS NULL OR v.vendor_code LIKE @pattern OR v.vendor_name LIKE @pattern
               OR v.contact_name LIKE @pattern OR v.email LIKE @pattern OR v.phone LIKE @pattern)
        """;

    private const string SelectSql = """
        SELECT vendor_id AS VendorId, college_id AS CollegeId, vendor_code AS VendorCode,
               vendor_name AS VendorName, contact_name AS ContactName, email AS Email, phone AS Phone,
               address AS Address, status AS Status, created_by AS CreatedBy, created_at AS CreatedAt,
               updated_by AS UpdatedBy, updated_at AS UpdatedAt
        FROM finance_vendors
        """;

    public async Task<FinanceVendorPageDto> ListAsync(DbConnection connection, FinanceVendorQuery query, long collegeId, CancellationToken cancellationToken)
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
        var rows = await connection.QueryAsync<FinanceVendorDto>(new CommandDefinition($"""
            {SelectSql}
            WHERE college_id=@collegeId
              AND (@status IS NULL OR status=@status)
              AND (@search IS NULL OR vendor_code LIKE @pattern OR vendor_name LIKE @pattern
                   OR contact_name LIKE @pattern OR email LIKE @pattern OR phone LIKE @pattern)
            ORDER BY vendor_name, vendor_id LIMIT @PageSize OFFSET @offset
            """, args, cancellationToken: cancellationToken));
        return new FinanceVendorPageDto { Items = rows.AsList(), Page = query.Page, PageSize = query.PageSize, TotalCount = total };
    }

    public Task<FinanceVendorDto?> GetAsync(DbConnection connection, long vendorId, long collegeId, CancellationToken cancellationToken) =>
        connection.QuerySingleOrDefaultAsync<FinanceVendorDto>(new CommandDefinition(
            SelectSql + " WHERE vendor_id=@vendorId AND college_id=@collegeId", new { vendorId, collegeId }, cancellationToken: cancellationToken));

    public async Task<FinanceVendorDto> CreateAsync(DbConnection connection, FinanceVendorWriteRequest request, long collegeId, long actorId, CancellationToken cancellationToken)
    {
        await connection.ExecuteAsync(new CommandDefinition("""
            INSERT INTO finance_vendors(college_id,vendor_code,vendor_name,contact_name,email,phone,address,status,created_by)
            VALUES(@collegeId,@VendorCode,@VendorName,@ContactName,@Email,@Phone,@Address,@Status,@actorId)
            """, new { collegeId, request.VendorCode, request.VendorName, request.ContactName, request.Email,
                request.Phone, request.Address, request.Status, actorId }, cancellationToken: cancellationToken));
        var id = await connection.ExecuteScalarAsync<long>(new CommandDefinition("SELECT LAST_INSERT_ID()", cancellationToken: cancellationToken));
        return (await GetAsync(connection, id, collegeId, cancellationToken))!;
    }

    public async Task<FinanceVendorDto?> UpdateAsync(DbConnection connection, long vendorId, FinanceVendorWriteRequest request, long collegeId, long actorId, CancellationToken cancellationToken)
    {
        await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE finance_vendors
            SET vendor_code=@VendorCode,vendor_name=@VendorName,contact_name=@ContactName,email=@Email,
                phone=@Phone,address=@Address,status=@Status,updated_by=@actorId,updated_at=UTC_TIMESTAMP()
            WHERE vendor_id=@vendorId AND college_id=@collegeId
            """, new { vendorId, collegeId, request.VendorCode, request.VendorName, request.ContactName,
                request.Email, request.Phone, request.Address, request.Status, actorId }, cancellationToken: cancellationToken));
        return await GetAsync(connection, vendorId, collegeId, cancellationToken);
    }
}
