using BTech.DTOs.Fees;
using BTech.Repositories.Interfaces;
using System.Data.Common;
using Dapper;

namespace BTech.Repositories.Implementations;

public sealed class FeeConcessionRepository : IFeeConcessionRepository
{
    public const string CollegeScopedFromSql = """
        FROM fee_assignments fa
        INNER JOIN students s ON s.student_id=fa.student_id
        INNER JOIN fee_structures fs ON fs.fee_structure_id=fa.fee_structure_id
        WHERE s.college_id=@collegeId
          AND fs.college_id=@collegeId
          AND fa.concession_amount > 0
          AND (@status IS NULL OR fa.status=@status)
          AND (@search IS NULL OR s.student_code LIKE @pattern OR s.full_name LIKE @pattern
               OR fs.structure_code LIKE @pattern OR fs.structure_name LIKE @pattern
               OR fa.assignment_code LIKE @pattern)
        """;

    public async Task<FeeConcessionPageDto> ListAsync(DbConnection connection, FeeConcessionQuery query, long collegeId, CancellationToken cancellationToken = default)
    {
        var parameters = new
        {
            collegeId,
            status = query.Status == "ALL" ? null : query.Status,
            search = query.Search,
            pattern = query.Search is null ? null : $"%{query.Search}%",
            query.PageSize,
            offset = (query.Page - 1) * query.PageSize
        };
        var total = await connection.ExecuteScalarAsync<long>(
            new CommandDefinition($"SELECT COUNT(*) {CollegeScopedFromSql}", parameters, cancellationToken: cancellationToken));
        var rows = await connection.QueryAsync<FeeConcessionDto>(new CommandDefinition($"""
            SELECT fa.fee_assignment_id AS FeeAssignmentId,
                   s.student_id AS StudentId,
                   s.student_code AS StudentCode,
                   s.full_name AS StudentName,
                   fs.fee_structure_id AS FeeStructureId,
                   fs.structure_code AS FeeStructureCode,
                   fs.structure_name AS FeeStructureName,
                   fs.academic_year_id AS AcademicYearId,
                   fa.assigned_amount AS AssignedAmount,
                   fa.concession_amount AS ConcessionAmount,
                   fa.net_amount AS NetAmount,
                   fa.assigned_on AS AssignedOn,
                   fa.status AS Status,
                   fa.remarks AS Remarks
            {CollegeScopedFromSql}
            ORDER BY fa.assigned_on DESC, fa.fee_assignment_id DESC
            LIMIT @PageSize OFFSET @offset
            """, parameters, cancellationToken: cancellationToken));

        return new FeeConcessionPageDto
        {
            Items = rows.AsList(),
            Page = query.Page,
            PageSize = query.PageSize,
            TotalCount = total
        };
    }
}
